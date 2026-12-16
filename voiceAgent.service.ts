
import { Injectable, Logger } from '@nestjs/common';
import { OpenAI } from 'openai';
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { PassThrough, Readable } from 'stream';
import { Transform } from 'stream';
import { pipeline } from 'stream/promises';
import { join } from 'path';
// Optional: speaker (native; use when available). Fallback: play-sound
let Speaker: any = null;
let WavReader: any = null;
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Speaker = require('speaker');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    WavReader = require('wav').Reader;
} catch (e) {
    // speaker not installed or failed to build (e.g. Windows without VS, Linux missing libasound2-dev)
    if (process.env.NODE_ENV !== 'test') {
        console.warn('[VoiceAgentService] Speaker lib not available (streaming disabled):', (e as Error).message);
    }
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const playSound = require('play-sound');

// VoiceAgentService is used to manage voice agents
@Injectable()
export class VoiceAgentService {
    private readonly logger = new Logger(VoiceAgentService.name);

    constructor(private readonly openai: OpenAI) { }

    async generateContext(base64Image: string, instructions: string): Promise<string> {
        const response = await this.openai.responses.create({
            model: "gpt-4o-mini",
            input: [
                {
                    role: "user",
                    content: [
                        {
                            type: "input_text",
                            text: `From the image, describe the event that is happening as an alert with appearance.Keep it short and concise. ${instructions}`,
                        },
                        {
                            type: "input_image",
                            image_url: `data:image/jpeg;base64,${base64Image}`,
                            detail: "auto",   // ✅ REQUIRED
                        },
                    ],
                },
            ],
        });

        return response.output_text;
    }

    async generateContextfromImage(imagePath: string, instructions: string): Promise<string> {
        const base64Image = fs.readFileSync(imagePath, { encoding: 'base64' });
        const response = await this.openai.responses.create({
            model: "gpt-4o-mini",
            input: [
                {
                    role: "user",
                    content: [
                        {
                            type: "input_text",
                            text: `From the image, describe the event that is happening as an alert with appearance. The name of the triggered event is ${instructions}. `,
                        },
                        {
                            type: "input_image",
                            image_url: `data:image/jpeg;base64,${base64Image}`,
                            detail: "auto",   // ✅ REQUIRED
                        },
                    ],
                },
            ],
        });

        return response.output_text;
    }


    async generateAudioAlert(content: string, streamToSpeaker = false): Promise<Buffer> {
        const response = await this.openai.audio.speech.create({
            model: "gpt-4o-mini-tts",
            input: content,
            voice: "coral",
            response_format: "wav",
            instructions: "Speak in authoritative tone and with confidence",
        });

        const useSpeaker = streamToSpeaker && Speaker && WavReader && response.body;
        const useAplay = streamToSpeaker && !Speaker && process.platform === 'linux' && response.body;

        if (useSpeaker) {
            this.logger.log('generateAudioAlert: using Speaker stream path');
            const chunks: Buffer[] = [];
            const tee = new Transform({
                transform(chunk: Buffer, _enc, cb) {
                    chunks.push(chunk);
                    this.push(chunk);
                    cb();
                },
            });
            const nodeStream = Readable.fromWeb(response.body as any);
            const reader = new WavReader();
            let speaker: any = null;
            reader.on('format', (format: { channels: number; sampleRate: number; bitDepth: number }) => {
                speaker = new Speaker(format);
                reader.pipe(speaker);
            });
            await pipeline(nodeStream, tee, reader);
            return Buffer.concat(chunks);
        }

        if (useAplay) {
            return this.streamToAplay(response.body as ReadableStream<Uint8Array>);
        }

        if (streamToSpeaker && !useSpeaker && !useAplay) {
            this.logger.warn(
                `generateAudioAlert: streaming skipped - Speaker=${!!Speaker} platform=${process.platform} response.body=${!!response?.body}`,
            );
        }
        this.logger.log('generateAudioAlert: using audio buffer path');
        return Buffer.from(await response.arrayBuffer());
    }



    async createEventAction(imagePath: string, instructions: string): Promise<void> {
        if (!imagePath || typeof imagePath !== 'string') {
            throw new Error('createEventAction requires a non-empty imagePath (or use event.frame for base64 image)');
        }
        const base64Image = fs.readFileSync(imagePath, { encoding: 'base64' });
        const context = await this.generateContext(base64Image, instructions);
        const audio = await this.generateAudioAlert(context, true);
        // Play via playWavBuffer only when neither Speaker nor aplay was used (e.g. Windows without speaker)
        const usedStreaming = Speaker || (process.platform === 'linux');
        if (!usedStreaming) {
            this.logger.log('createEventAction: fallback to audio buffer (playWavBuffer)');
            this.playWavBuffer(audio);
        }
    }

    async streamEventAction(imagePath: string, instructions: string): Promise<string> {
        if (!imagePath || typeof imagePath !== 'string') {
            throw new Error('streamEventAction requires a non-empty imagePath (or use event.frame for base64 image)');
        }
        try{
            const base64Image = fs.readFileSync(imagePath, { encoding: 'base64' });
            return this.streamAudioToSpeaker(base64Image, instructions);
        } catch (error) {
            this.logger.warn('streamEventAction failed: ' + error.message);
            return '';
        }
    }

    /**
     * Streams WAV from response body to aplay (ALSA). Uses aplay - to read WAV from stdin.
     */
    private async streamToAplay(body: ReadableStream<Uint8Array>): Promise<Buffer> {
        this.logger.log('generateAudioAlert: using aplay stream path');
        const chunks: Buffer[] = [];
        const nodeStream = Readable.fromWeb(body as any);
        const tee = new Transform({
            transform(chunk: Buffer, _enc, cb) {
                chunks.push(chunk);
                this.push(chunk);
                cb();
            },
        });

        const player = spawn('aplay', ['-'], { stdio: ['pipe', 'ignore', 'pipe'] });
        player.on('error', (err) => {
            this.logger.warn('streamToAplay: aplay failed', err.message);
        });
        player.stdin?.on('error', () => { }); // EPIPE when aplay closes early is normal
        nodeStream.pipe(tee).pipe(player.stdin!, { end: true });

        await new Promise<void>((resolve, reject) => {
            tee.on('finish', resolve);
            tee.on('error', reject);
            nodeStream.on('error', reject);
        });
        return Buffer.concat(chunks);
    }

    async streamAudioToSpeaker(base64Image: string, instructions: string): Promise<string> {
        this.logger.log('streamAudioToSpeaker: using stream path');
        const stream = await this.openai.chat.completions.create({
            model: "gpt-4o-audio-preview",
            stream: true,
            modalities: ["text", "audio"],
            messages: [
                {
                    role: "user",
                    content: [
                        {
                            type: "text",
                            text: `Generate a security alert in ONE short sentence (max 12 words). State event type and brief appearance only. No explanation. ${instructions}`,
                        },
                        {
                            type: "image_url",
                            image_url: {
                                url: `data:image/png;base64,${base64Image}`,
                                detail: "low",
                            },
                        },
                    ],
                },
            ],
            audio: {
                voice: "alloy",
                format: "wav",
            },
        });

        const useSpeaker = Speaker && WavReader;
        const useAplay = process.platform === 'linux' && !useSpeaker;
        if (!useSpeaker && !useAplay) {
            throw new Error("Speaker or aplay required for streamAudioToSpeaker (Linux)");
        }

        const passThrough = new PassThrough();
        if (useSpeaker) {
            const reader = new WavReader();
            passThrough.pipe(reader);
            reader.on("format", (format: { channels: number; sampleRate: number; bitDepth: number }) => {
                reader.pipe(new Speaker(format));
            });
        } else {
            const player = spawn('aplay', ['-'], { stdio: ['pipe', 'ignore', 'pipe'] });
            player.stdin?.on('error', () => { });
            passThrough.pipe(player.stdin!, { end: true });
        }

        let hasAudio = false;
        let transcript = "";
        for await (const chunk of stream) {
            const delta = (chunk as any).choices?.[0]?.delta;
            if (delta?.content) {
                transcript += delta.content;
            }
            if (delta?.audio?.data) {
                hasAudio = true;
                passThrough.write(Buffer.from(delta.audio.data, "base64"));
            }
        }
        passThrough.end();

        if (!hasAudio) {
            throw new Error("No audio returned from stream");
        }
        return transcript;
    }

    /**
     * Plays WAV buffer. Prefers Speaker, then aplay on Linux, else play-sound.
     * Temp file is intentionally NOT deleted automatically to avoid Windows
     * media players failing (0x80070002) due to timing.
     */
    async playWavBuffer(buffer: Buffer): Promise<void> {
        if (!buffer?.length) return;
        const tmpPath = path.join(
            os.tmpdir(),
            `alert-${Date.now()}-${Math.random().toString(36).slice(2)}.wav`,
        );
        fs.writeFile(tmpPath, buffer, (writeErr) => {
            if (writeErr) return;
            if (Speaker && WavReader) {
                this.logger.log('playWavBuffer: using Speaker');
                const readStream = fs.createReadStream(tmpPath);
                const reader = new WavReader();
                readStream.pipe(reader);
                reader.on('format', (format: { channels: number; sampleRate: number; bitDepth: number }) => {
                    reader.pipe(new Speaker(format));
                });
            } else if (process.platform === 'linux') {
                this.logger.log('playWavBuffer: using aplay');
                spawn('aplay', [tmpPath], { stdio: 'ignore' }).on('error', (err) => {
                    this.logger.warn('playWavBuffer: aplay failed', err.message);
                    const p = playSound({});
                    p.play(tmpPath, () => { });
                });
            } else {
                this.logger.log('playWavBuffer: using play-sound');
                const player = playSound({});
                player.play(tmpPath, () => { });
            }
        });
    }

    

    

}
import { Repository } from "typeorm";

import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { VoiceAgentService } from "../voiceAgent.service";
import { join, resolve } from "path";
import { database } from "src/database/sqlite.config";
import { AudioGenDb } from "src/database/schema/audioGen.schema";
import { OpenAI } from "openai";
import * as fs from "fs";
import { Readable } from "stream";
import { spawn } from "child_process";
//import Speaker from "speaker";
import { Reader as WavReader } from "wav";
import playSound from "play-sound";
import { aixVoice } from "src/onprem-ai/engine/aixVoice";

@Injectable()
export class GenAudioService {
  private readonly logger = new Logger(GenAudioService.name);
  constructor(private readonly openai: OpenAI, private readonly aixVoice: aixVoice) {}

  async createAudio(
    instructions: string,
    tone: string,
    isLive: boolean,
  ): Promise<any> {
    return new Promise(async (resolve, reject) => {
      try {

        const outputDir = join(process.cwd(), "audio", "generated_audio");
        if (!fs.existsSync(outputDir)) {
          await fs.mkdirSync(outputDir, { recursive: true });
        }
        let audioPath: string;
        if(process.env.USE_ONPREM_AI === "true") {
          audioPath = await this.aixVoice.textToWav(instructions, outputDir);
        } else {
          const audioFile = await this.generateAudioFile(instructions, tone, outputDir);
          audioPath = audioFile.filePath;
        }

        const audio = {
          audioPath: audioPath,
          context: instructions,
          tone: tone,
          isLive: isLive ? 1 : 0,
        };

        if (audio.audioPath && audio.context && audio.tone) {
          database.run(
            `INSERT INTO audio_gen (audioPath, context, tone, isLive)
           VALUES (?, ?, ?, ?)`,
            [audio.audioPath, audio.context, audio.tone, audio.isLive],
            function (err) {
              if (err) return reject(new BadRequestException(err.message));

              resolve({
                audioId: this.lastID,
                ...audio,
              });
            },
          );
        } else {
          reject(new Error("Audio creation failed"));
        }
      } catch (e) {
        reject(e);
      }
    });
  }

  async findAllAudios(): Promise<any[]> {
    return new Promise((resolve, reject) => {
      database.all("SELECT * FROM audio_gen", (err, rows) => {
        if (err) return reject(new BadRequestException(err.message));
        resolve(rows);
      });
    });
  }

  async findAudioById(id: number): Promise<any> {
    return new Promise((resolve, reject) => {
      database.get(
        "SELECT * FROM audio_gen WHERE audioId = ?",
        [id],
        (err, row) => {
          if (err) return reject(new BadRequestException(err.message));
          resolve(row);
        },
      );
    });
  }

  async updateAudioById(id: number, body: any): Promise<any> {
    return new Promise((resolve, reject) => {
      database.run(
        `UPDATE audio_gen SET audioPath = ?, context = ?, tone = ?, isLive = ? WHERE audioId = ?`,
        [body.audioPath, body.context, body.tone, body.isLive, id],
        function (err) {
          if (err) return reject(new BadRequestException(err.message));
          resolve({ updated: this.lastID });
        }
      );
    });
  }

  async generateAudioFile(
    instructions: string,
    tone: string,
    audioPath: string,
  ): Promise<{ filePath: string }> {
    this.logger.log("generateAudioFile: using generateAudioFile path");

    const response = await this.openai.audio.speech.create({
      model: "gpt-4o-mini-tts",
      input: instructions,
      voice: "coral",
      response_format: "wav",
      instructions: tone,
    });
    
    const fileName = `alert-${Date.now()}-${Math.random().toString(36).slice(2)}.wav`;
    const filePath = join(audioPath, fileName);

    const fileStream = fs.createWriteStream(filePath);
    const nodeStream = Readable.fromWeb(response.body as any);

    // 🔥 Stream directly to file (no buffering in RAM)
    await new Promise<void>((resolve, reject) => {
      nodeStream.pipe(fileStream);

      nodeStream.on("error", reject);
      fileStream.on("finish", resolve);
      fileStream.on("error", reject);
    });

    return { filePath };
  }

  async playAudioFile(filePath: string): Promise<void> {
    if (!filePath || !fs.existsSync(filePath)) {
      this.logger.warn("playAudioFile: file does not exist", filePath);
      return;
    }

    // if (Speaker && WavReader) {
    //   this.logger.log("playAudioFile: using Speaker");

    //   const readStream = fs.createReadStream(filePath);
    //   const reader = new WavReader();

    //   readStream.pipe(reader);
    //   reader.on(
    //     "format",
    //     (format: {
    //       channels: number;
    //       sampleRate: number;
    //       bitDepth: number;
    //     }) => {
    //       reader.pipe(new Speaker(format));
    //     },
    //   );
    // } else 
    if (process.platform === "linux") {
      this.logger.log("playAudioFile: using aplay");
      spawn("aplay", [filePath], { stdio: "ignore" }).on("error", (err) => {
        this.logger.warn("playAudioFile: aplay failed", err.message);
        const p = playSound({});
        p.play(filePath, () => {});
      });
    } else {
      this.logger.log("playAudioFile: using play-sound");
      const player = playSound({});
      player.play(filePath, () => {});
    }
  }
}

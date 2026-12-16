import { BadRequestException, Injectable } from "@nestjs/common";
import { AudioDeviceService } from "src/audio-device/audio-device.service";
import { database } from "src/database/sqlite.config";
import { GenAudioService } from "../genAudio/genAudio.service";
import { join } from "path";
import fs from "fs";
import { newWavFileName, resolveWavOutputPath } from "src/onprem-ai/engine/audioOutputPath";

// AudioFileService is used to create and manage audio files
@Injectable()
export class AudioFileService {
  constructor(private readonly audioDeviceService: AudioDeviceService, private readonly genAudioService: GenAudioService) {}

  async createAudioFile(audioName: string, audioPath: string): Promise<any> {
    return new Promise((resolve, reject) => {
      database.run(
        `INSERT INTO audio_file (audioName, audioPath) VALUES (?, ?. ?, ?)`,
        [audioName, audioPath, "context", "tone"],
      );
    });
  }

  async createAudioFileWithContextAndTone(audioName: string, audioPath: string, context: string, tone: string): Promise<any> {
    return new Promise((resolve, reject) => {
      database.run(
        `INSERT INTO audio_file (audioName, audioPath, context, tone) VALUES (?, ?, ?, ?)`,
        [audioName, audioPath, context, tone],
        function (err) {
          if (err) return reject(new BadRequestException(err.message));
          resolve({
            audioId: this.lastID,
            audioName: audioName,
            audioPath: audioPath,
            context: context,
            tone: tone,
            createdAt: new Date().toISOString()
          });
        }
      );
    });
  }

  async generateAudioFile(audioName: string, instructions: string, tone: string): Promise<any> {
    return new Promise(async (resolve, reject) => {
        try {
            
            const audioFilePath = join(process.cwd(), "", "audio", "testAudio");
            if (!fs.existsSync(audioFilePath)) {
                await fs.mkdirSync(audioFilePath, { recursive: true });
            }
            const audioFile = await this.genAudioService.generateAudioFile(instructions, tone, audioFilePath);
            const audio = {
                audioName: audioName,
                audioPath: audioFile.filePath,
                context: instructions,
                tone: tone
            };
            if (audio.audioPath && audio.context && audio.tone) {
                database.run(
                    `INSERT INTO audio_file (audioName, audioPath, context, tone) VALUES (?, ?, ?, ?)`,
                    [audio.audioName, audio.audioPath, audio.context, audio.tone],
                    function (err) {
                        if (err) return reject(new BadRequestException(err.message));
                        resolve({
                            audioId: this.lastID,
                            ...audio
                        });
                    }
                );
            }
            else {
                reject(new BadRequestException("Audio generation failed"));
            }
        } catch (error) {
            reject(error);
        }
    });
  }

  async findAllAudioFiles(): Promise<any[]> {
    return new Promise((resolve, reject) => {
      database.all(`SELECT * FROM audio_file`, function (err, rows) {
        if (err) return reject(new BadRequestException(err.message));
        resolve(rows);
      });
    });
  }

  async findAudioFileById(id: number): Promise<any> {
    return new Promise((resolve, reject) => {
      database.get(`SELECT * FROM audio_file WHERE id = ?`, [id], function (err, row) {
        if (err) return reject(new BadRequestException(err.message));
        resolve(row);
      });
    });
  }

  async deleteAudioFileById(id: number): Promise<any> {
    return new Promise((resolve, reject) => {
      database.run(`DELETE FROM audio_file WHERE id = ?`, [id], function (err) {
        if (err) return reject(new BadRequestException(err.message));
        resolve({ deleted: this.changes });
      });
    });
  }

}


import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Logger,
  Param,
  ParseIntPipe,
  Post,
} from "@nestjs/common";
import { ApiBody, ApiOperation, ApiParam, ApiTags } from "@nestjs/swagger";
import { AudioFileService } from "./audioFile.service";
import { NetgeniumService } from "src/audio-device/netgenium.service";
import { GenAudioService } from "../genAudio/genAudio.service";
import { CreateAudioFileDto, GenerateAudioFileDto, PlayNetgeniumDto } from "./dto/audio-file.dto";
import { OnpremAiService } from "src/onprem-ai/onprem-ai.service";
import { HumanMessage } from "@langchain/core/messages";
import { join } from "path";
import * as fs from "fs";
import { aixVoice } from "src/onprem-ai/engine/aixVoice";

// AudioFileController is used to create and manage audio files
@ApiTags("agent / audioFile")
@Controller("agent/audioFile")
export class AudioFileController {
  private readonly logger = new Logger(AudioFileController.name);
  constructor(
    private readonly audioFileService: AudioFileService,
    private readonly netgeniumService: NetgeniumService,
    private readonly genAudioService: GenAudioService,
    private readonly onpremAiService: OnpremAiService,
    private readonly aixVoice: aixVoice,
  ) {}

  @Post("create")
  @ApiOperation({ summary: "Register an existing audio file in the database" })
  @ApiBody({ type: CreateAudioFileDto })
  async createAudioFile(@Body() body: CreateAudioFileDto): Promise<unknown> {
    try {
      return await this.audioFileService.createAudioFile(body.audioName, body.audioPath);
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
  }

  @Post("generate")
  @ApiOperation({ summary: "Generate speech audio and persist metadata" })
  @ApiBody({ type: GenerateAudioFileDto })
  async generateAudioFile(@Body() body: GenerateAudioFileDto): Promise<unknown> {
    try {
      if (process.env.USE_ONPREM_AI === "true") {
        const audioFilePath = join(process.cwd(), "", "audio", "testAudio");
        if (!fs.existsSync(audioFilePath)) {
          await fs.mkdirSync(audioFilePath, { recursive: true });
        }
        const audioPath = await this.aixVoice.textToWav(body.instructions, audioFilePath);
        return await this.audioFileService.createAudioFileWithContextAndTone(
          body.audioName,
          audioPath,
          body.instructions,
          body.tone,
        );
      } else {
        return await this.audioFileService.generateAudioFile(body.audioName, body.instructions, body.tone);
      }
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
  }

  @Post("generate1")
  @ApiOperation({ summary: "Generate speech audio and persist metadata" })
  @ApiBody({ type: GenerateAudioFileDto })
  async generateAudioFile1(@Body() body: GenerateAudioFileDto): Promise<unknown> {
    try {
      if (process.env.USE_ONPREM_AI === "true") {
        const audioFilePath = join(process.cwd(), "", "audio", "testAudio");
        if (!fs.existsSync(audioFilePath)) {
          await fs.mkdirSync(audioFilePath, { recursive: true });
        }
        const audioPathResult = await this.onpremAiService.getLlm().streamAudioResponse(new HumanMessage(body.instructions), audioFilePath);
        return await this.audioFileService.createAudioFileWithContextAndTone(
          body.audioName,
          audioPathResult,
          body.instructions,
          body.tone,
        );
      } else {
        return await this.audioFileService.generateAudioFile(body.audioName, body.instructions, body.tone);
      }
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
  }

  @Get("all")
  @ApiOperation({ summary: "List all audio_file rows" })
  async findAllAudioFiles(): Promise<unknown[]> {
    try {
      return await this.audioFileService.findAllAudioFiles();
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
  }

  @Get(":id")
  @ApiOperation({ summary: "Get one audio_file row by id" })
  @ApiParam({ name: "id", example: 1 })
  async findAudioFileById(@Param("id", ParseIntPipe) id: number): Promise<unknown> {
    try {
      return await this.audioFileService.findAudioFileById(id);
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
  }

  @Delete(":id")
  @ApiOperation({ summary: "Delete an audio_file row by id" })
  @ApiParam({ name: "id", example: 1 })
  async deleteAudioFileById(@Param("id", ParseIntPipe) id: number): Promise<unknown> {
    try {
      return await this.audioFileService.deleteAudioFileById(id);
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
  }

  @Post("play-netgenium/:id")
  @ApiOperation({ summary: "Play stored WAV on a Netgenium device" })
  @ApiParam({ name: "id", example: 1 })
  @ApiBody({ type: PlayNetgeniumDto })
  async playNetgeniumAudioFileById(
    @Param("id", ParseIntPipe) id: number,
    @Body() body: PlayNetgeniumDto,
  ): Promise<unknown> {
    try {
      const audioPath = await this.audioFileService.findAudioFileById(id);
      if (!audioPath) {
        throw new BadRequestException("Audio file not found");
      }
      return await this.netgeniumService.playWavFromLocation(
        (audioPath as { audioPath: string }).audioPath,
        body.deviceId,
      );
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
  }

  @Post("play-speaker/:id")
  @ApiOperation({ summary: "Play stored audio file on the server speaker (genAudio pipeline)" })
  @ApiParam({ name: "id", example: 1 })
  async playSpeakerAudioFile(@Param("id", ParseIntPipe) id: number): Promise<unknown> {
    try {
      const row = await this.audioFileService.findAudioFileById(id);
      if (!row) {
        throw new BadRequestException("Audio file not found");
      }
      return await this.genAudioService.playAudioFile((row as { audioPath: string }).audioPath);
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
  }
}

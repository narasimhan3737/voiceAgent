import { Controller, Post, Body, Get, Param, Logger } from "@nestjs/common";
import { GenAudioService } from "./genAudio.service";
import { BadRequestException } from "@nestjs/common";

@Controller("agent/genAudio")
export class GenAudioController {
  private readonly logger = new Logger(GenAudioController.name);
  constructor(private readonly genAudioService: GenAudioService) {}

  @Post("create")
  async createAudio(
    @Body()
    body: {
      instructions: string;
      tone: string;
      isLive: boolean;
    },
  ): Promise<any> {
    try {
      return await this.genAudioService.createAudio(
        body.instructions,
        body.tone,
        body.isLive,
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Get("all")
  async findAllAudios(): Promise<any[]> {
    try {
      return await this.genAudioService.findAllAudios();
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Get(":id")
  async findAudioById(@Param("id") id: number): Promise<any> {
    try {
      return await this.genAudioService.findAudioById(id);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Post("update/:id")
  async updateAudioById(@Param("id") id: number, @Body() body: any): Promise<any> {
    try {
      return await this.genAudioService.updateAudioById(id, body);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Post("play/:id")
  async playAudioById(@Param("id") id: number): Promise<any> {
    try {
      const audio = await this.genAudioService.findAudioById(id);
      this.logger.log("playAudioById: audio", audio);
      if (!audio) {
        throw new BadRequestException("Audio not found");
      }
      return await this.genAudioService.playAudioFile(audio.audioPath);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }
}

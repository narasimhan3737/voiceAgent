import { Module } from "@nestjs/common";
import { OpenAI } from "openai";
import { AgentController } from "./voiceAgent.controller";
import { VoiceAgentService } from "./voiceAgent.service";
import { GenAudioController } from "./genAudio/genAudio.controller";
import { GenAudioService } from "./genAudio/genAudio.service";
import { AudioFileController } from "./audioFile/audioFile.controller";
import { AudioFileService } from "./audioFile/audioFile.service";
import { AudioDeviceModule } from "../audio-device/audio-device.module";
import { OnpremAiModule } from "../onprem-ai/onprem-ai.module";

// AgentModule is used to manage voice agents
@Module({
  imports: [AudioDeviceModule, OnpremAiModule],
  controllers: [AgentController, GenAudioController, AudioFileController],
  providers: [
    {
      provide: OpenAI,
      useFactory: () => new OpenAI({ apiKey: process.env.OPENAI_API_KEY }),
    },
    VoiceAgentService,
    GenAudioService,
    AudioFileService,
  ],
  exports: [VoiceAgentService, GenAudioService],
})
export class AgentModule {}

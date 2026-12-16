import { ApiProperty } from "@nestjs/swagger";

export class CreateAudioFileDto {
  @ApiProperty({ description: "Display name for the audio row", example: "door-chime" })
  audioName: string;

  @ApiProperty({ description: "Filesystem path or URL to the audio file", example: "C:/audio/clip.wav" })
  audioPath: string;
}

export class GenerateAudioFileDto {
  @ApiProperty({ example: "greeting-1" })
  audioName: string;

  @ApiProperty({ description: "Text instructions for TTS generation", example: "Say hello to visitors in one short sentence." })
  instructions: string;

  @ApiProperty({ description: "Voice tone hint passed to the generator", example: "friendly" })
  tone: string;
}

export class PlayNetgeniumDto {
  @ApiProperty({ description: "Netgenium speaker device id", example: 1 })
  deviceId: number;
}

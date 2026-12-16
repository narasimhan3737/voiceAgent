import { BadRequestException, Body, Controller, Header, Post } from '@nestjs/common';
import { VoiceAgentService } from './voiceAgent.service';

// AgentController is used to manage voice agents
@Controller('agent')
export class AgentController {
    constructor(private readonly voiceAgentService: VoiceAgentService) {}

    @Post('get-context')
    async getContext(@Body() body: { base64Image: string, instructions: string }): Promise<string> {
        try {
            return await this.voiceAgentService.generateContext(body.base64Image, body.instructions);
        } catch (error) {
            throw new BadRequestException(error.message);
        }
    }

    @Post('generate-alert')
    @Header('Content-Type', 'audio/wav')
    async generateAudioAlert(@Body() body: { content: string }): Promise<Buffer> {
        try {
            return await this.voiceAgentService.generateAudioAlert(body.content);
        } catch (error) {
            throw new BadRequestException(error.message);
        }
    }

    @Post('create-event-action')
    @Header('Content-Type', 'audio/wav')
    async createEventAction(@Body() body: { imagePath: string, instructions: string }): Promise<String> {
        try {
            return await this.voiceAgentService.streamEventAction(body.imagePath, body.instructions);
        } catch (error) {
            throw new BadRequestException(error.message);
        }
    }

    

}

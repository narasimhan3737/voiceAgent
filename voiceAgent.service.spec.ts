import { Test, TestingModule } from '@nestjs/testing';
import { VoiceAgentService } from './voiceAgent.service';

// VoiceAgentService is used to manage voice agents
describe('AgentService', () => {
  let service: VoiceAgentService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [VoiceAgentService],
    }).compile();

    service = module.get<VoiceAgentService>(VoiceAgentService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});

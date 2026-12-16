# Voice Agent Spike

NestJS module spike for **image → spoken alert** flows: vision describes a camera/event frame, TTS turns that into WAV audio, and the service can stream or play the alert locally.

Originally extracted from a larger Nest app (imports sibling modules such as `audio-device` and `onprem-ai`). Useful as a reference for wiring OpenAI vision + audio into event actions.

## What it does

| Endpoint / flow | Role |
|-----------------|------|
| `POST /agent/get-context` | Vision (`gpt-4o-mini`): short alert text from a base64 image + instructions |
| `POST /agent/generate-alert` | TTS (`gpt-4o-mini-tts`): WAV buffer from alert text |
| `POST /agent/create-event-action` | Image path → context → streamed/spoken alert |
| `genAudio` / `audioFile` | Supporting controllers for generated and stored audio |

Playback prefers native `speaker` streaming when available, falls back to `aplay` on Linux, then buffer + `play-sound` elsewhere.

## Layout

```
voiceAgent.module.ts
voiceAgent.controller.ts
voiceAgent.service.ts
voiceAgent.*.spec.ts
genAudio/                 # generate-audio helpers
audioFile/                # audio file DTO + controller/service
```

## Requirements

- NestJS host app (this folder is a module, not a standalone server)
- `OPENAI_API_KEY`
- Optional native deps: `speaker` + `wav` (or ALSA `aplay` on Linux)

## Integration sketch

```ts
import { AgentModule } from './voiceAgent/voiceAgent.module';

@Module({
  imports: [AgentModule /* , AudioDeviceModule, OnpremAiModule as needed */],
})
export class AppModule {}
```

Set `OPENAI_API_KEY` in the host environment before starting the API.

## Spike status

- Focused on alert UX (context quality, streaming latency, Windows vs Linux playback).
- Sibling imports may need stubs or the real modules from the parent product when running alone.
- Specs cover controller/service smoke paths; extend them in the host test suite.

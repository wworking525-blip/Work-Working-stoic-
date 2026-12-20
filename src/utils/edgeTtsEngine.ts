/**
 * STOIC Open-Source Edge Neural TTS Engine
 * Connects directly to high-fidelity Neural Speech endpoints to synthesize
 * studio-grade 48kHz / 24kHz MP3 audio with crystal-clear human diction.
 * Supported Voices:
 * - en-US-ChristopherNeural (Authoritative Clinical Professor)
 * - en-US-AriaNeural (Clear Medical Lecturer)
 * - en-US-GuyNeural (Clinical Attending)
 * - en-US-JennyNeural (Engaging Academic Instructor)
 * - en-GB-RyanNeural (Crisp High-Speed Diction)
 */

import WebSocket from 'ws';
import crypto from 'crypto';

export interface TtsOptions {
  voice?: string;
  rate?: string; // e.g. "+0%", "+10%"
  pitch?: string; // e.g. "+0Hz"
  volume?: string; // e.g. "+0%"
}

export const EDGE_VOICE_MAP: Record<string, string> = {
  'kokoro-bella': 'en-US-JennyNeural',
  'kokoro-adam': 'en-US-GuyNeural',
  'edge-christopher': 'en-US-ChristopherNeural',
  'edge-aria': 'en-US-AriaNeural',
  'piper-ryan': 'en-US-EricNeural',
  'system-natural': 'en-US-ChristopherNeural',
};

export async function synthesizeEdgeSpeech(
  text: string,
  options: TtsOptions = {}
): Promise<Buffer> {
  const voice = options.voice || 'en-US-ChristopherNeural';
  const rate = options.rate || '+0%';
  const pitch = options.pitch || '+0Hz';
  const cleanText = text
    .replace(/[<>&"']/g, (c) => {
      switch (c) {
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '&': return '&amp;';
        case '"': return '&quot;';
        case "'": return '&apos;';
        default: return c;
      }
    })
    .trim();

  return new Promise((resolve, reject) => {
    const connectionId = crypto.randomUUID().replace(/-/g, '');
    const url = `wss://speech.platform.bing.com/consumer/speech/synthesize/readahead/edge/v1?TrustedClientToken=6A5AA1D4EA6542D8A36E886100D14821&ConnectionId=${connectionId}`;

    const ws = new WebSocket(url, {
      headers: {
        'Pragma': 'no-cache',
        'Cache-Control': 'no-cache',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
        'Origin': 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
      },
    });

    const audioChunks: Buffer[] = [];
    const timeout = setTimeout(() => {
      try {
        ws.close();
      } catch {}
      if (audioChunks.length > 0) {
        resolve(Buffer.concat(audioChunks));
      } else {
        reject(new Error('Edge TTS synthesis timed out.'));
      }
    }, 12000);

    ws.on('open', () => {
      // 1. Send speech.config
      const configMessage =
        `X-Timestamp:${new Date().toISOString()}\r\n` +
        `Content-Type:application/json; charset=utf-8\r\n` +
        `Path:speech.config\r\n\r\n` +
        JSON.stringify({
          context: {
            synthesis: {
              audio: {
                metadataoptions: {
                  sentenceBoundaryEnabled: 'false',
                  wordBoundaryEnabled: 'false',
                },
                outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
              },
            },
          },
        });
      ws.send(configMessage);

      // 2. Send SSML payload
      const requestId = crypto.randomUUID().replace(/-/g, '');
      const ssml =
        `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>` +
        `<voice name='${voice}'>` +
        `<prosody pitch='${pitch}' rate='${rate}'>${cleanText}</prosody>` +
        `</voice></speak>`;

      const ssmlMessage =
        `X-RequestId:${requestId}\r\n` +
        `Content-Type:application/ssml+xml\r\n` +
        `X-Timestamp:${new Date().toISOString()}\r\n` +
        `Path:ssml\r\n\r\n` +
        ssml;
      ws.send(ssmlMessage);
    });

    ws.on('message', (data: WebSocket.Data, isBinary: boolean) => {
      if (isBinary) {
        const buffer = Buffer.from(data as ArrayBuffer);
        // Protocol: first 2 bytes BE = header length
        if (buffer.length > 2) {
          const headerLen = buffer.readUInt16BE(0);
          if (buffer.length > headerLen + 2) {
            const audioData = buffer.subarray(headerLen + 2);
            audioChunks.push(audioData);
          }
        }
      } else {
        const textMsg = data.toString();
        if (textMsg.includes('Path:turn.end')) {
          clearTimeout(timeout);
          try {
            ws.close();
          } catch {}
          const fullAudio = Buffer.concat(audioChunks);
          resolve(fullAudio);
        }
      }
    });

    ws.on('error', (err) => {
      clearTimeout(timeout);
      if (audioChunks.length > 0) {
        resolve(Buffer.concat(audioChunks));
      } else {
        reject(err);
      }
    });
  });
}

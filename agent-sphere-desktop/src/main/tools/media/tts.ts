import { spawn } from 'node:child_process';
import type { LocalArtifactRegistry, LocalArtifact } from '../artifacts';
import type { LocalToolContext } from '../types';
import { probe } from './ffmpeg';

function psQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function synthesizeWindows(text: string, voice: string | undefined, speed: number, outputPath: string): Promise<void> {
  if (process.platform !== 'win32') {
    return Promise.reject(new Error('unsupported_platform'));
  }
  const rate = Math.max(-10, Math.min(10, Math.round((speed - 1) * 10)));
  const textBase64 = Buffer.from(text, 'utf8').toString('base64');
  const script = `$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
${voice ? `$s.SelectVoice(${psQuote(voice)})` : ''}
$s.Rate = ${rate}
$s.SetOutputToWaveFile(${psQuote(outputPath)})
$text = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String(${psQuote(textBase64)}))
$s.Speak($text)
$s.Dispose()
`;
  return new Promise((resolve, reject) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', '-'],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] },
    );
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore
      }
      finish(new Error('tts_timeout'));
    }, 120_000);
    const finish = (error?: Error): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve();
    };
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (error) => finish(error));
    child.on('close', (code) => {
      if (code === 0) finish();
      else finish(new Error(stderr.trim() || `tts_exit_${code ?? 'unknown'}`));
    });
    child.stdin.write(script);
    child.stdin.end();
  });
}

export async function synthesize(
  context: LocalToolContext,
  text: string,
  voice?: string,
  speed = 1,
): Promise<LocalArtifact> {
  if (!text.trim()) throw new Error('text is required');
  if (text.length > 2000) throw new Error('text is too long (max 2000 characters)');
  const output = await context.artifacts.artifactPath('tts.wav');
  await synthesizeWindows(text, voice, speed, output);
  let durationSec: number | undefined;
  try {
    durationSec = (await probe(context, output)).durationSec;
  } catch {
    // duration is best effort
  }
  return context.artifacts.register(output, {
    contentType: 'audio/wav',
    fileName: 'tts.wav',
    durationSec,
  });
}

export type { LocalArtifactRegistry };

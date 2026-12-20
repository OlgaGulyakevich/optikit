import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildArgs, findOnPath, inputArgs } from './ffmpeg.tool.js';

// ffmpeg reads a leading `scheme:` as a protocol (security scan 29.11.2026, F6): a folder named
// `file:` made it read a file anywhere on the disk, `http:` would open a connection.
describe('inputArgs', () => {
  it('hands ffmpeg an absolute path, which it cannot read as a protocol', () => {
    const args = inputArgs('file:/Users/someone/private.mp4');

    expect(args.at(-1)).toBe(join(process.cwd(), 'file:', 'Users', 'someone', 'private.mp4'));
  });

  it('allows only the file protocol for the input', () => {
    expect(inputArgs('clip.mp4').slice(0, 2)).toEqual(['-protocol_whitelist', 'file']);
  });

  // A `clip.mp4` holding an HLS playlist or a concat list would otherwise be followed.
  it.each([
    ['clip.mp4', 'mov'],
    ['Clip.MOV', 'mov'],
    ['clip.webm', 'matroska'],
    ['loop.gif', 'gif'],
  ])('pins the demuxer of %s to %s', (path, demuxer) => {
    expect(inputArgs(path).slice(2, 5)).toEqual(['-f', demuxer, '-i']);
  });

  it('refuses a file of a kind optikit does not read', () => {
    expect(() => inputArgs('list.m3u8')).toThrow(/not a video optikit reads/);
  });
});

// On Windows a bare `ffmpeg` is looked up in the working folder before PATH (F5), so a project
// could ship its own ffmpeg.exe. The binary is found on PATH by hand instead.
describe('findOnPath', () => {
  const only = (...files: string[]) => (path: string) => files.includes(path);

  it('skips a relative PATH entry and takes the first absolute one that has the binary', () => {
    const found = findOnPath('ffmpeg', { path: '.:bin:/usr/local/bin:/opt/bin', platform: 'darwin', isFile: only('bin/ffmpeg', '/usr/local/bin/ffmpeg', '/opt/bin/ffmpeg') });

    expect(found).toBe('/usr/local/bin/ffmpeg');
  });

  it('looks for the .exe on Windows, with ; between entries and quotes around one', () => {
    const found = findOnPath('ffmpeg', {
      path: '.;"C:\\Program Files\\ffmpeg\\bin";C:\\Windows',
      platform: 'win32',
      isFile: only('C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe'),
    });

    expect(found).toBe('C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe');
  });

  it('gives nothing when no absolute entry has it, rather than a bare name', () => {
    expect(findOnPath('ffprobe', { path: '.;tools', platform: 'win32', isFile: () => true })).toBeUndefined();
  });
});

describe('buildArgs', () => {
  const after = (args: string[], flag: string) => args[args.indexOf(flag) + 1];

  it('writes H.264 unless AV1 is asked for', () => {
    const args = buildArgs({ input: 'a.mov', output: 'a.mp4', crf: 28 });
    expect([after(args, '-c:v'), after(args, '-crf'), after(args, '-pix_fmt')]).toEqual(['libx264', '28', 'yuv420p']);
  });

  it('writes AV1 in 10 bits, with the index in front like every mp4', () => {
    const args = buildArgs({ input: 'a.mov', output: 'a.av1.mp4', crf: 45, codec: 'av1' });
    expect([after(args, '-c:v'), after(args, '-pix_fmt'), after(args, '-movflags')]).toEqual(['libsvtav1', 'yuv420p10le', '+faststart']);
  });
});

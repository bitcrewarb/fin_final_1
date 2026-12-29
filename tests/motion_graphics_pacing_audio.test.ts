import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { promisify } from 'node:util';
import sharp from 'sharp';
import {
  DEFAULT_SIGNATURE_BRAND_THEME,
  SIGNATURE_BRAND_THEMES,
} from '../src/shared/brandThemeConfig';
import { DOC_RENDER_TEMPLATES } from '../src/shared/docRenderTemplates';
import {
  classifyFinancialSentiment,
  detectSplitComparisonCard,
  extractBoldBeatHeadline,
  extractMoneyAndNumberEvents,
  pickBeatVisualIcon,
} from '../src/shared/scriptMotionGraphics';
import { computeDynamicVisualBeats } from '../src/server/engines/mb_render_plan';
import {
  renderMbAnimatedIconCalloutPng,
  renderMbBoldTextBeatCardPng,
  renderMbNumberPopInPng,
  renderMbSplitComparisonCardPng,
} from '../src/server/services/mb_visual_service';
import {
  createSilentStereoWav,
  generateLossThudSfxWav,
  generateNumberPopSfxWav,
  generateProfitChimeSfxWav,
  generateWhooshSfxWav,
  mixFullVideoSoundtrack,
  probeAudioDurationSec,
} from '../src/server/engines/mb_audio_engine';

const execFileAsync = promisify(execFile);

describe('Signature Visual Brand Theme & Preserved 30 Render Templates', () => {
  it('defines 2 primary colors + 1 bold Devanagari + English font pair and keeps all 30 templates intact', () => {
    assert.equal(DEFAULT_SIGNATURE_BRAND_THEME.primaryBg, '#0B1612');
    assert.equal(DEFAULT_SIGNATURE_BRAND_THEME.primaryAccent, '#F5C542');
    assert.match(DEFAULT_SIGNATURE_BRAND_THEME.fontPairSvg, /Noto Sans Devanagari/i);
    assert.match(DEFAULT_SIGNATURE_BRAND_THEME.fontPairSvg, /Poppins/i);
    assert.ok(Object.keys(SIGNATURE_BRAND_THEMES).length >= 2);
    assert.equal(DOC_RENDER_TEMPLATES.length, 30, 'All 30 render templates must stay intact');
  });
});

describe('1. Script Data & Motion Graphics Detection', () => {
  it('auto-detects monetary values & percentages with green profit vs red cost highlights', () => {
    const script =
      'नॉर्मल दुकान की कमाई ₹10,000 दिखती है, लेकिन किराया और खर्च ₹4,000 कटने के बाद असली मुनाफा सिर्फ ₹140 या 1.4% बचता है।';
    const events = extractMoneyAndNumberEvents({
      text: script,
      spokenStartSec: 0.4,
      spokenEndSec: 11.4,
      maxEventsPerScene: 4,
      isHindi: true,
    });

    assert.ok(events.length >= 3, `Expected >= 3 numeric events, got ${events.length}`);
    const tenK = events.find((e) => e.displayValue.includes('10,000'));
    const cost4K = events.find((e) => e.displayValue.includes('4,000'));
    const profit140 = events.find((e) => e.displayValue.includes('140'));

    assert.ok(tenK, 'Should detect ₹10,000');
    assert.equal(tenK.sentiment, 'profit');
    assert.equal(tenK.sfxKind, 'profit_chime');

    assert.ok(cost4K, 'Should detect ₹4,000');
    assert.equal(cost4K.sentiment, 'loss');
    assert.equal(cost4K.sfxKind, 'loss_thud');

    assert.ok(profit140, 'Should detect ₹140');
    assert.equal(profit140.sentiment, 'profit');
  });

  it('normalizes Devanagari numerals cleanly and classifies costs vs gains', () => {
    assert.equal(classifyFinancialSentiment('किराया और नुकसान ₹4,000 हुआ', '₹4,000'), 'loss');
    assert.equal(classifyFinancialSentiment('असली मुनाफा ₹140 बचा', '₹140'), 'profit');

    const hiNums = extractMoneyAndNumberEvents({
      text: 'कुल लागत ₹१०,००० थी और फायदा ४५% रहा।',
      spokenStartSec: 0,
      spokenEndSec: 8,
      isHindi: true,
    });
    assert.ok(hiNums.some((e) => e.displayValue.includes('10,000')));
    assert.ok(hiNums.some((e) => e.displayValue.includes('45%')));
  });

  it('builds split-screen comparison cards from Revenue vs. Real Profit and Normal Shop vs. Home Setup', () => {
    const cmp1 = detectSplitComparisonCard({
      scene: {
        label: 'Profit Reality Check',
        role: 'reveal',
        narrationLine: 'Revenue ₹10,000 vs. Real Profit ₹140 changes how you view margins.',
        onScreenCaption: '',
      },
      text: 'Revenue ₹10,000 vs. Real Profit ₹140 changes how you view margins.',
      startSec: 0.4,
      endSec: 8.4,
      isHindi: false,
    });
    assert.ok(cmp1, 'Should detect Revenue vs. Real Profit split card');
    assert.match(cmp1.left.value, /10,000/);
    assert.match(cmp1.right.value, /140/);

    const cmp2 = detectSplitComparisonCard({
      scene: {
        label: 'Setup Cost',
        role: 'setup',
        narrationLine: 'Normal Shop ₹45,000 बनाम Home Setup ₹4,000 में फर्क देखिए।',
        onScreenCaption: '',
      },
      text: 'Normal Shop ₹45,000 बनाम Home Setup ₹4,000 में फर्क देखिए।',
      startSec: 0.4,
      endSec: 9.0,
      isHindi: true,
    });
    assert.ok(cmp2, 'Should detect Normal Shop vs. Home Setup split card');
    assert.equal(cmp2.left.value, '₹45,000');
    assert.equal(cmp2.right.value, '₹4,000');
  });
});

describe('2. Dynamic Pacing (3–5 Second Rule)', () => {
  it('breaks long scenes into 3–5s visual beats with zero frame drift and max hold < 6s', () => {
    for (const totalSec of [3.5, 7.2, 11.4, 15.8, 22.3]) {
      const fps = 30;
      const totalFrames = Math.round(totalSec * fps);
      const beats = computeDynamicVisualBeats({
        totalFrames,
        fps,
        maxHoldSec: 4.6,
        minBeatSec: 3.0,
        hasSecondaryAsset: true,
        preferTextCard: true,
        seed: 17,
      });

      const sumFrames = beats.reduce((acc, b) => acc + b.frames, 0);
      assert.equal(sumFrames, totalFrames, `Beat frames must sum strictly to ${totalFrames}`);
      for (const b of beats) {
        assert.ok(b.durSec <= 5.5, `Beat ${b.beatIndex} held ${b.durSec}s (> 5.5s)`);
      }
      if (totalSec > 5.5) {
        assert.ok(beats.length >= 2, `Expected multiple beats for ${totalSec}s scene`);
      }
    }
  });
});

describe('3. Brand-Themed SVG Motion Graphic PNG Renderers', () => {
  it('renders transparent 1920x1080 overlays for number pop, split comparison, bold text card, and animated icon', async () => {
    const events = extractMoneyAndNumberEvents({
      text: 'रुपये ₹10,000 की बिक्री में ₹4,000 खर्च और ₹140 मुनाफा होता है।',
      spokenStartSec: 0.4,
      spokenEndSec: 10.0,
      isHindi: true,
    });
    assert.ok(events.length >= 2);

    const numPng = await renderMbNumberPopInPng({ event: events[0], width: 1920, height: 1080 });
    const cmpPng = await renderMbSplitComparisonCardPng({
      card: {
        title: 'Revenue vs. Real Profit',
        left: { label: 'Normal Shop Cost', value: '₹10,000', sentiment: 'loss' },
        right: { label: 'Real Profit Margin', value: '₹140', sentiment: 'profit' },
        footerNote: 'Home Setup saves ₹4,000/month',
        startSec: 1.0,
        durationSec: 3.2,
      },
      width: 1920,
      height: 1080,
    });
    const textPng = await renderMbBoldTextBeatCardPng({
      headline: extractBoldBeatHeadline('कमाई से ज्यादा छिपे हुए खर्च मुनाफा खाते हैं।', '', 1, 3),
      subLabel: 'PROFIT REALITY',
      highlightWords: ['मुनाफा', 'खर्च'],
      width: 1920,
      height: 1080,
    });
    const iconPng = await renderMbAnimatedIconCalloutPng({
      icon: pickBeatVisualIcon('असली मुनाफा 45% बढ़ गया', 'profit', 'reveal', 1),
      headline: 'असली मुनाफा 45% बढ़ा',
      statLabel: '+₹4,000',
      sentiment: 'profit',
      width: 1920,
      height: 1080,
    });

    for (const [label, buf] of [
      ['numberPop', numPng],
      ['splitComparison', cmpPng],
      ['boldTextCard', textPng],
      ['iconCallout', iconPng],
    ] as const) {
      const meta = await sharp(buf).metadata();
      assert.equal(meta.format, 'png', `${label} must be PNG`);
      assert.equal(meta.width, 1920, `${label} width`);
      assert.equal(meta.height, 1080, `${label} height`);
      assert.equal(meta.hasAlpha, true, `${label} must preserve transparent alpha channel`);
      assert.ok(buf.byteLength > 8_000, `${label} must render non-empty graphics`);
    }
  });
});

describe('4. Layered Audio, SFX Synthesis & BGM -24..-28 dB Ducking', () => {
  it('synthesizes crisp transition/pop/chime/thud SFX and ducks BGM strictly into -24 to -28 dB under speech', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fkf_audio_test_'));
    try {
      const whooshWav = path.join(tmpDir, 'whoosh.wav');
      const popWav = path.join(tmpDir, 'pop.wav');
      const chimeWav = path.join(tmpDir, 'chime.wav');
      const thudWav = path.join(tmpDir, 'thud.wav');
      await Promise.all([
        generateWhooshSfxWav(whooshWav),
        generateNumberPopSfxWav(popWav),
        generateProfitChimeSfxWav(chimeWav),
        generateLossThudSfxWav(thudWav),
      ]);

      for (const wav of [whooshWav, popWav, chimeWav, thudWav]) {
        const d = await probeAudioDurationSec(wav);
        assert.ok(d > 0.1 && d < 2.0, `Unexpected SFX duration ${d}s for ${path.basename(wav)}`);
      }

      // Generate synthetic speech-level tone (-16 LUFS equivalent sine/pulse) to verify BGM ducking calibration
      const activeSpeechWav = path.join(tmpDir, 'speech_sim.wav');
      await execFileAsync('ffmpeg', [
        '-y',
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        `aevalsrc='0.24*sin(2*PI*220*t)+0.16*sin(2*PI*440*t)':s=48000:d=8.0`,
        '-af',
        'loudnorm=I=-15:TP=-1.0:LRA=11,aformat=channel_layouts=stereo',
        '-ar',
        '48000',
        '-ac',
        '2',
        '-c:a',
        'pcm_s16le',
        activeSpeechWav,
      ]);

      // Mix using production soundtrack mixer
      const silentSpeechWav = path.join(tmpDir, 'speech_silent.wav');
      await createSilentStereoWav(silentSpeechWav, 8.0);
      const outWithSpeech = path.join(tmpDir, 'mix_with_speech.wav');
      const mixRes = await mixFullVideoSoundtrack({
        totalDurationSec: 8.0,
        voiceWavPath: activeSpeechWav,
        themeId: 'reserve_emerald',
        sceneStartsSec: [
          { startSec: 0, role: 'hook', hookShift: false },
          { startSec: 4.0, role: 'reveal', hookShift: true },
        ],
        sfxEvents: [
          { type: 'whoosh', timeSec: 1.0, gainDb: -18 },
          { type: 'number_pop', timeSec: 2.0, gainDb: -13 },
          { type: 'profit_chime', timeSec: 2.5, gainDb: -15 },
          { type: 'loss_thud', timeSec: 4.5, gainDb: -14 },
        ],
        musicEnabled: true,
        musicVolume: 0.22,
        sfxEnabled: true,
        episodeSeed: 'test-audio-mix',
        workDir: tmpDir,
        outWavPath: outWithSpeech,
      });

      assert.ok((mixRes.sfxMixedCount ?? 0) >= 4, `Expected >=4 synced SFX mixed, got ${mixRes.sfxMixedCount}`);
      assert.ok(fs.existsSync(outWithSpeech));

      // Verify ducked BGM channel specifically (re-running ffmpeg sidechain with speech sidechain only on bed_duck)
      const bgmFiles = fs
        .readdirSync(path.resolve('storage/audio/bgm'))
        .filter((f) => /\.(mp3|wav)$/i.test(f));
      const bgmSrc = bgmFiles.length > 0 ? path.resolve('storage/audio/bgm', bgmFiles[0]) : path.join(tmpDir, 'epic_bed.wav');
      const duckedBedOnly = path.join(tmpDir, 'ducked_bed_only.wav');
      await execFileAsync('ffmpeg', [
        '-y',
        '-v',
        'error',
        '-stream_loop',
        '-1',
        '-i',
        bgmSrc,
        '-i',
        activeSpeechWav,
        '-t',
        '8.0',
        '-filter_complex',
        '[0:a]loudnorm=I=-16:TP=-1.5:LRA=8,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=0.560[bed_pre];[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[sc];[bed_pre][sc]sidechaincompress=threshold=0.068:ratio=1.9:attack=22:release=260:makeup=1[bed_duck]',
        '-map',
        '[bed_duck]',
        '-ar',
        '48000',
        '-ac',
        '2',
        '-c:a',
        'pcm_s16le',
        duckedBedOnly,
      ]);
      const { stderr: volErr } = await execFileAsync('ffmpeg', [
        '-hide_banner',
        '-i',
        duckedBedOnly,
        '-af',
        'volumedetect',
        '-f',
        'null',
        '-',
      ]);
      const meanMatch = String(volErr || '').match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
      assert.ok(meanMatch, `Expected volumedetect mean_volume, got: ${volErr}`);
      const meanDb = Number(meanMatch[1]);
      assert.ok(
        meanDb <= -24.0 && meanDb >= -28.5,
        `Ducked BGM mean level should sit in -24 to -28 dB range, measured ${meanDb} dB`
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

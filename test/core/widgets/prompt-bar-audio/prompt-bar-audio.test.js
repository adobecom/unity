import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';
import { sendKeys, setViewport } from '@web/test-runner-commands';
import { getConfig } from '../../../../unitylibs/scripts/utils.js';

const {
  default: PromptBarAudioWidget,
  createVoiceHeading,
} = await import('../../../../unitylibs/core/widgets/prompt-bar-audio/prompt-bar-audio.js');

describe('Prompt Bar Audio voice description text spacing', () => {
  let stylesheet;

  before(async () => {
    stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = '/unitylibs/core/widgets/prompt-bar-audio/prompt-bar-audio.css';
    document.head.append(stylesheet);
    await new Promise((resolve, reject) => {
      stylesheet.addEventListener('load', resolve, { once: true });
      stylesheet.addEventListener('error', reject, { once: true });
    });
  });

  after(() => {
    stylesheet.remove();
    document.body.replaceChildren();
  });

  it('creates the voice section title as a level-two heading', () => {
    const heading = createVoiceHeading('Choose a voice');

    expect(heading.tagName).to.equal('H2');
    expect(heading.classList.contains('unity-slf-copy-label')).to.equal(true);
    expect(heading.classList.contains('unity-paf-voice-heading')).to.equal(true);
    expect(heading.textContent).to.equal('Choose a voice');
  });

  function addVoiceSection(width, labels) {
    const widget = document.createElement('div');
    widget.className = 'unity-prompt-bar-audio';
    const section = document.createElement('div');
    section.className = 'unity-paf-voice-section';
    section.style.width = `${width}px`;

    const row = document.createElement('div');
    row.className = 'unity-paf-voice-row unity-paf-voice-row-peek';
    row.setAttribute('role', 'list');
    labels.forEach((label) => {
      const item = document.createElement('div');
      item.className = 'unity-paf-voice-item';
      item.setAttribute('role', 'listitem');

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'unity-paf-voice-tile';

      const text = document.createElement('span');
      text.className = 'unity-paf-voice-tile-text';

      const description = document.createElement('span');
      description.className = 'unity-paf-voice-desc';
      description.textContent = label;
      description.style.setProperty('line-height', '1.5', 'important');
      description.style.setProperty('letter-spacing', '0.12em', 'important');
      description.style.setProperty('word-spacing', '0.16em', 'important');

      const player = document.createElement('span');
      player.className = 'unity-paf-voice-player';
      text.append(description);
      tile.append(text, player);
      item.append(tile);
      row.append(item);
    });

    section.append(row);
    widget.append(section);
    document.body.append(widget);
    return { row, section };
  }

  it('keeps complete desktop voice descriptions visible with text-spacing overrides', async () => {
    await setViewport({ width: 1440, height: 900 });
    const labels = [
      'Young Adult • Female',
      'Young Adult • Non-binary',
      'Middle Aged • Female',
    ];
    const { section, row } = addVoiceSection(900, labels);
    const tiles = row.querySelectorAll('.unity-paf-voice-tile');

    tiles.forEach((tile) => {
      const description = tile.querySelector('.unity-paf-voice-desc');
      const range = document.createRange();
      range.selectNodeContents(description);
      const fragments = [...range.getClientRects()];
      const descriptionBounds = description.getBoundingClientRect();
      const tileBounds = tile.getBoundingClientRect();

      expect(description.childElementCount).to.equal(0);
      expect(fragments.length).to.be.greaterThan(0);
      expect(getComputedStyle(description).whiteSpace).to.equal('normal');
      fragments.forEach((fragment) => {
        expect(fragment.left).to.be.at.least(descriptionBounds.left - 1);
        expect(fragment.right).to.be.at.most(descriptionBounds.right + 1);
        expect(fragment.top).to.be.at.least(tileBounds.top);
        expect(fragment.bottom).to.be.at.most(tileBounds.bottom);
      });
      expect(getComputedStyle(tile).padding).to.equal('14px');
      const expectedWidth = window.matchMedia('(max-width: 1199px)').matches ? 201 : 231;
      expect(tile.getBoundingClientRect().width).to.equal(expectedWidth);
    });
    expect(section.getBoundingClientRect().width).to.equal(900);
  });

  it('fits mobile tiles to the row, keeps labels readable, and shows a next-card peek', async () => {
    await setViewport({ width: 390, height: 844 });
    const labels = [
      'Young Adult • Female',
      'Young Adult • Non-binary',
      'Middle Aged • Female',
    ];
    const { row, section } = addVoiceSection(260, labels);
    const tiles = row.querySelectorAll('.unity-paf-voice-tile');
    const rowBounds = row.getBoundingClientRect();
    const firstBounds = tiles[0].getBoundingClientRect();
    const nextBounds = tiles[1].getBoundingClientRect();
    const visibleNextCardWidth = rowBounds.right - nextBounds.left;

    expect(firstBounds.width).to.be.lessThan(rowBounds.width);
    expect(firstBounds.width).to.be.within(190, 210);
    expect(visibleNextCardWidth).to.be.within(35, 75);
    expect(row.scrollWidth).to.be.greaterThan(row.clientWidth);

    tiles.forEach((tile, index) => {
      const description = tile.querySelector('.unity-paf-voice-desc');
      const textBounds = tile.querySelector('.unity-paf-voice-tile-text').getBoundingClientRect();
      const tileBounds = tile.getBoundingClientRect();

      expect(description.textContent).to.equal(labels[index]);
      expect(description.childElementCount).to.equal(0);
      expect(getComputedStyle(description).whiteSpace).to.equal('normal');
      expect(getComputedStyle(tile).alignItems).to.equal('center');
      expect(Math.abs((textBounds.top + textBounds.bottom) / 2 - (tileBounds.top + tileBounds.bottom) / 2)).to.be.lessThan(1);
      expect(getComputedStyle(tile).padding).to.equal('14px');
      expect(tile.getBoundingClientRect().height).to.be.greaterThan(60);
    });
    expect(section.getBoundingClientRect().width).to.equal(260);
  });

  it('wraps tablet labels vertically without expanding tile widths', async () => {
    await setViewport({ width: 768, height: 1024 });
    const labels = [
      'Young Adult • Female',
      'Young Adult • Non-binary',
      'Middle Aged • Female',
    ];
    const { row } = addVoiceSection(520, labels);
    const tiles = row.querySelectorAll('.unity-paf-voice-tile');

    tiles.forEach((tile, index) => {
      const description = tile.querySelector('.unity-paf-voice-desc');
      const range = document.createRange();
      range.selectNodeContents(description);
      const lineTops = new Set([...range.getClientRects()].map((rect) => rect.top));

      expect(tile.getBoundingClientRect().width).to.be.at.most(231);
      expect(description.textContent).to.equal(labels[index]);
      expect(getComputedStyle(description).whiteSpace).to.equal('normal');
      expect(tile.getBoundingClientRect().height).to.be.greaterThan(60);
      if (index === 1) expect(lineTops.size).to.be.greaterThan(1);
    });
  });

  it('detects an overflowing four-card row in a 900px viewport', async () => {
    await setViewport({ width: 900, height: 900 });
    const labels = ['One', 'Two', 'Three', 'Four'];
    const { row } = addVoiceSection(750, labels);

    expect(row.scrollWidth).to.be.greaterThan(row.clientWidth);
    expect(row.children).to.have.length(4);
  });
});

describe('Prompt Bar Audio voice tile play/pause accessible name', () => {
  const voiceRows = [
    { Name: 'Brittney', Description: 'Young Adult Female' },
    { Name: 'Marcus', Description: 'Middle Aged Male' },
  ];
  let sandbox;
  let audioUrl;
  let originalLocale;
  let lastAudio;

  function createSilentWavBlob() {
    const samples = 800;
    const view = new DataView(new ArrayBuffer(44 + samples));
    const writeText = (offset, text) => [...text].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)));
    writeText(0, 'RIFF');
    view.setUint32(4, 36 + samples, true);
    writeText(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, 8000, true);
    view.setUint32(28, 8000, true);
    view.setUint16(32, 1, true);
    view.setUint16(34, 8, true);
    writeText(36, 'data');
    view.setUint32(40, samples, true);
    for (let i = 0; i < samples; i += 1) view.setUint8(44 + i, 128);
    return new Blob([view.buffer], { type: 'audio/wav' });
  }

  async function mountWidget(extraRows = '') {
    document.body.innerHTML = `<div class="unity workflow-firefly widget-prompt-bar-audio dark"><div><div><ul>
      <li><span class="icon icon-verb-speech"></span><a href="/test/assets/img.svg">audio</a></li>
      <li><span class="icon icon-placeholder-voice"></span>Choose a voice</li>
      ${extraRows}
      <li><span class="icon icon-operation-test-voices"></span></li>
    </ul></div></div></div>`;
    const el = document.querySelector('.unity');
    const widget = new PromptBarAudioWidget(el, el, { targetCfg: { actionMap: {} } }, '');
    await widget.initWidget();
    return widget;
  }

  function buttonNames() {
    const row = document.querySelector('.unity-paf-voice-row');
    expect(row.getAttribute('role')).to.equal('list');
    return [...row.children].map((item) => {
      expect(item.getAttribute('role')).to.equal('listitem');
      const button = item.querySelector(':scope > button[type="button"].unity-paf-voice-tile');
      expect(button).to.exist;
      expect(button.hasAttribute('aria-label')).to.be.false;
      return ['.unity-paf-voice-name', '.unity-paf-voice-desc', '.unity-paf-voice-action.unity-slf-sr-only']
        .map((selector) => button.querySelector(selector).textContent)
        .join(' ');
    });
  }

  before(() => {
    audioUrl = URL.createObjectURL(createSilentWavBlob());
    originalLocale = getConfig().locale;
    getConfig().locale = { prefix: '' };
  });

  after(() => {
    URL.revokeObjectURL(audioUrl);
    getConfig().locale = originalLocale;
  });

  beforeEach(() => {
    sandbox = sinon.createSandbox();
    sandbox.stub(window, 'fetch').callsFake(async (url) => {
      if (!`${url}`.endsWith('/unity/configs/prompt/test-voices.json')) return { ok: false, status: 404 };
      return { ok: true, json: async () => ({ content: { data: voiceRows.map((row) => ({ ...row, url: audioUrl })) } }) };
    });
    sandbox.stub(HTMLMediaElement.prototype, 'paused').get(function isPaused() {
      return !this.fakePlaying;
    });
    sandbox.stub(HTMLMediaElement.prototype, 'play').callsFake(function play() {
      lastAudio = this;
      this.fakePlaying = true;
      this.dispatchEvent(new Event('play'));
      return Promise.resolve();
    });
    sandbox.stub(HTMLMediaElement.prototype, 'pause').callsFake(function pause() {
      this.fakePlaying = false;
      this.dispatchEvent(new Event('pause'));
    });
  });

  afterEach(() => {
    sandbox.restore();
    document.body.replaceChildren();
  });

  it('names each voice button with its text and the authored play action', async () => {
    await mountWidget(`
      <li><span class="icon icon-placeholder-play-voice"></span>Reproducir voz</li>
      <li><span class="icon icon-placeholder-pause-voice"></span>Pausar voz</li>`);

    expect(buttonNames()).to.deep.equal([
      'Brittney Young Adult Female Reproducir voz',
      'Marcus Middle Aged Male Reproducir voz',
    ]);
  });

  it('falls back to English action text when the labels are not authored', async () => {
    await mountWidget();

    expect(buttonNames()).to.deep.equal([
      'Brittney Young Adult Female Play voice',
      'Marcus Middle Aged Male Play voice',
    ]);
  });

  it('announces pause while playing or buffering and play again once paused', async () => {
    await mountWidget(`
      <li><span class="icon icon-placeholder-play-voice"></span>Reproducir voz</li>
      <li><span class="icon icon-placeholder-pause-voice"></span>Pausar voz</li>`);
    const tile = document.querySelector('.unity-paf-voice-tile');
    document.body.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
    });
    tile.focus();

    await sendKeys({ press: 'Enter' });
    expect(HTMLMediaElement.prototype.play.callCount).to.equal(1);
    expect(buttonNames()[0]).to.equal('Brittney Young Adult Female Pausar voz');

    lastAudio.dispatchEvent(new Event('waiting'));
    expect(tile.querySelector('.unity-paf-voice-player--buffering')).to.exist;
    expect(buttonNames()[0]).to.equal('Brittney Young Adult Female Pausar voz');

    const pauseCallsOnPlayingAudio = () => HTMLMediaElement.prototype.pause.thisValues
      .filter((audio) => audio === lastAudio).length;
    expect(pauseCallsOnPlayingAudio()).to.equal(0);

    await sendKeys({ press: 'Space' });
    expect(pauseCallsOnPlayingAudio()).to.equal(1);
    expect(buttonNames()[0]).to.equal('Brittney Young Adult Female Reproducir voz');
  });
});

import { createAscii, setLabel, type AsciiPlayer } from './player.js';

// Side-effect entry point; safe to import during a server build.
if (typeof customElements !== 'undefined' && !customElements.get('ascii-player')) {
  class AsciiElement extends HTMLElement {
    static observedAttributes = ['src', 'autoplay', 'loop', 'color', 'label'];
    private player?: AsciiPlayer;
    connectedCallback() {
      if (!this.shadowRoot) {
        const shadow = this.attachShadow({ mode: 'open' });
        const style = document.createElement('style');
        style.textContent = ':host{display:block} :host([hidden]){display:none}';
        shadow.append(style, document.createElement('div'));
        (shadow.lastElementChild as HTMLElement).style.height = '100%';
      }
      this.mount();
    }
    disconnectedCallback() {
      this.player?.destroy();
      this.player = undefined;
    }
    attributeChangedCallback(name: string, _previous: string | null, value: string | null) {
      if (!this.isConnected || !this.shadowRoot) return;
      const stage = this.shadowRoot.lastElementChild!.firstElementChild as HTMLElement | null;
      // Presentation only. Keep the loaded clip, its clock and the current frame.
      if (stage && name === 'color') stage.style.color = value ?? '';
      else if (stage && name === 'label') setLabel(stage, value);
      else this.mount();
    }
    private mount() {
      this.player?.destroy();
      const src = this.getAttribute('src');
      if (!src) {
        this.player = undefined;
        return;
      }
      this.player = createAscii(this.shadowRoot!.lastElementChild as HTMLElement, {
        src,
        autoplay: this.hasAttribute('autoplay'),
        loop: this.hasAttribute('loop'),
        color: this.getAttribute('color') ?? undefined,
        label: this.getAttribute('label') ?? undefined,
        onError: (error) => this.dispatchEvent(new CustomEvent('error', { detail: error })),
      });
    }
    play() {
      this.player?.play();
    }
    pause() {
      this.player?.pause();
    }
    seek(ms: number) {
      this.player?.seek(ms);
    }
  }
  customElements.define('ascii-player', AsciiElement);
}

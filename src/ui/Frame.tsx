import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import './tokens.css';

export interface FrameProps {
  /** The product's name, at the top left. It links to `href`, unless this is that page. */
  name?: { label: string; href?: string };
  progress?: string;
  skip?: { label: string; href: string };
  heading: string;
  intro?: string;
  /** The longest text this place will hold, so that it can keep the room for it. */
  introRoom?: string;
  /** Right under the intro, such as a main button that comes first on a phone. */
  lead?: ComponentChildren;
  /** Title of the contract panel. Give it whenever `paper` is given. */
  paperLabel?: string;
  paper?: ComponentChildren;
  /** Title of the money panel. Give it whenever `money` is given. */
  moneyLabel?: string;
  money?: ComponentChildren;
  /**
   * A compact PayoutBar for the top of a phone. It shows once the amount in `money` has scrolled away,
   * and stays while `controls` are in view. It stays off where it would fill too much of the window.
   * It repeats the money panel, so screen readers skip it.
   */
  pinned?: ComponentChildren;
  controls?: ComponentChildren;
  /** Puts the controls over the panels, in the page itself, so reading and Tab follow what is seen. */
  controlsFirst?: boolean;
  /** One line, to the left of the main button. */
  takeaway?: ComponentChildren;
  /** `quiet` outlines the button, for a step back such as a reset. */
  main?: { label: string; onClick(): void; quiet?: boolean };
  /** Another way on, read after the main button and shown under `controls`. */
  second?: ComponentChildren;
  footer: ComponentChildren;
  children?: ComponentChildren;
}

/** The pinned bar may fill this much of the window's height. */
const PINNED_SHARE = 0.3;
/** Room left between the bar and a control that gets focus, so its question shows too. */
const PINNED_GAP = 48;

/** Pins the bar while the amount in `money` is above the window and `controls` are still in it. */
function usePinned(on: boolean) {
  const money = useRef<HTMLElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const amount = money.current?.querySelector('.payout-amount');
    const used = controls.current;
    const pinned = bar.current;
    if (!on || !amount || !used || !pinned) return;

    // Checked on every scroll, because a jump from one control to the next can skip past an observer.
    function check() {
      const height = pinned!.offsetHeight;
      const fits = height > 0 && height <= window.innerHeight * PINNED_SHARE;
      used!.style.setProperty('--pinned-room', fits ? `${height + PINNED_GAP}px` : '0px');
      const { top, bottom } = used!.getBoundingClientRect();
      const inUse = top < window.innerHeight && bottom > height;
      setShown(fits && inUse && amount!.getBoundingClientRect().bottom < height);
    }

    const sizes = new ResizeObserver(check);
    sizes.observe(pinned);
    sizes.observe(document.documentElement);
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      sizes.disconnect();
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, [on]);

  return { money, controls, bar, shown };
}

export function Frame(props: FrameProps) {
  const { name, progress, skip, heading, intro, lead, paper, money, pinned, controls, takeaway, main, second } = props;
  const pin = usePinned(Boolean(pinned));

  // With keys, because the two trade places when a tablet is turned, and focus has to stay where it is.
  const panels = (paper || money) && (
      <div class="frame-panels" key="panels">
        {paper && (
          <section class="frame-panel frame-paper">
            <h2>{props.paperLabel}</h2>
            {paper}
          </section>
        )}
        {money && (
          <section class="frame-panel frame-money" ref={pin.money}>
            <h2>{props.moneyLabel}</h2>
            {money}
          </section>
        )}
      </div>
    );
  const lower = (
    <div class="frame-lower" key="lower">
      {controls && (
        <div class="frame-controls" ref={pin.controls}>
          {pinned && (
            <div class={pin.shown ? 'frame-pinned is-shown' : 'frame-pinned'} ref={pin.bar} aria-hidden="true">
              {pinned}
            </div>
          )}
          {controls}
        </div>
      )}
      {props.children && <div class="frame-body">{props.children}</div>}
      {(takeaway || main) && (
        <div class="frame-action">
          {takeaway && <p class="frame-takeaway">{takeaway}</p>}
          {main && (
            <button type="button" class={main.quiet ? 'main-button is-quiet' : 'main-button'} onClick={main.onClick}>
              {main.label}
            </button>
          )}
        </div>
      )}
      {second && <div class="frame-second">{second}</div>}
    </div>
  );

  return (
    <div class="frame">
      <header class="frame-top">
        {name?.href && (
          <a class="frame-name" href={name.href}>
            {name.label}
          </a>
        )}
        {name && !name.href && <p class="frame-name">{name.label}</p>}
        {progress && <p class="frame-progress">{progress}</p>}
        {skip && (
          <a class="frame-skip link" href={skip.href}>
            {skip.label}
          </a>
        )}
      </header>
      <main class="frame-main">
        <div class="frame-intro">
          <h1>{heading}</h1>
          {intro && (
            <p data-room={props.introRoom}>
              <span>{intro}</span>
            </p>
          )}
          {lead}
        </div>
        {props.controlsFirst ? [lower, panels] : [panels, lower]}
      </main>
      <footer class="frame-footer">{props.footer}</footer>
    </div>
  );
}

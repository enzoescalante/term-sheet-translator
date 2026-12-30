import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';

export interface RangeFieldProps {
  label: string;
  /** Names the minus button. Read aloud before the label. */
  less: string;
  /** Names the plus button. Read aloud before the label. */
  more: string;
  min: number;
  max: number;
  step: number;
  /** How far a press of the minus or plus button goes, if further than one step of the slider. */
  tapStep?: number;
  value: number;
  format(n: number): string;
  onChange(n: number): void;
  /** Turns the control off and shows these words in place of the value. */
  off?: string;
  children?: ComponentChildren;
}

/** A slider with a minus and a plus button, so nobody has to drag. */
export function RangeField(props: RangeFieldProps) {
  const { label, less, more, min, max, step, tapStep = step, value, format, onChange, off } = props;
  const id = useId();
  const shown = off ?? format(value);
  const isOff = off !== undefined;

  function change(by: number) {
    const steps = Math.round((value + by - min) / step);
    // Rounding clears leftovers such as 0.30000000000000004.
    const next = Number(Math.min(max, Math.max(min, min + steps * step)).toFixed(6));
    if (!isOff && next !== value) onChange(next);
  }

  function button(kind: 'less' | 'more', name: string, atEnd: boolean) {
    return (
      <button
        type="button"
        id={`${id}-${kind}`}
        class={`step-button step-${kind}`}
        aria-label={name}
        aria-labelledby={`${id}-${kind} ${id}-label`}
        aria-disabled={isOff || atEnd}
        onClick={() => change(kind === 'less' ? -tapStep : tapStep)}
      />
    );
  }

  return (
    <div class="field">
      <div class="field-head">
        <label id={`${id}-label`} for={id}>
          {label}
        </label>
        <span class="field-value">{shown}</span>
      </div>
      <div class="field-row">
        {button('less', less, value <= min)}
        <input
          type="range"
          id={id}
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={isOff}
          aria-valuetext={shown}
          style={{ '--filled': `${((value - min) / (max - min)) * 100}%` }}
          onInput={(event) => onChange(Number(event.currentTarget.value))}
        />
        {button('more', more, value >= max)}
      </div>
      {props.children}
    </div>
  );
}

export type GuessControlProps = Omit<RangeFieldProps, 'off' | 'children'>;

export function GuessControl(props: GuessControlProps) {
  return (
    <div class="guess">
      <RangeField {...props} />
    </div>
  );
}

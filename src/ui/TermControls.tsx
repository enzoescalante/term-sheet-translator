import type { ComponentChildren } from 'preact';
import { useId, useRef } from 'preact/hooks';
import { LESSON_DEAL, type DealTerms } from '../deal/types.ts';
import { RangeField } from './GuessControl.tsx';

export interface TermLabels {
  less: string;
  more: string;
  salePrice: string;
  safeCap: string;
  noCap: string;
  pool: string;
  absorbedBy: { label: string; existing: string; everyone: string };
  preference: { label: string; one: string; two: string };
  participating: { label: string; no: string; yes: string };
}

export interface TermControlsProps {
  terms: DealTerms;
  /** A line under a control, such as why a change made no difference. */
  notes: Partial<Record<keyof DealTerms, string>>;
  labels: TermLabels;
  /** Turns off the question about who makes room for the pool, and shows this reason in place of its note. */
  poolChoiceOff?: string;
  /** Keeps the notes from being announced, for a page that announces each change itself. */
  quietNotes?: boolean;
  /** Prints a number of millions of dollars. */
  money(n: number): string;
  /** Prints a percentage from 0 to 100. */
  percent(n: number): string;
  onChange(next: DealTerms, changed: keyof DealTerms): void;
}

interface ChoiceProps<T> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  note: ComponentChildren;
  off?: boolean;
  onChange(value: T): void;
}

function Choice<T extends string | number | boolean>(props: ChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset class="field" disabled={props.off}>
      <legend>{props.label}</legend>
      <div class="choices">
        {props.options.map(({ value, label }) => (
          <label key={label} class="choice">
            <input
              type="radio"
              name={name}
              checked={value === props.value}
              onChange={() => props.onChange(value)}
            />
            {label}
          </label>
        ))}
      </div>
      {props.note}
    </fieldset>
  );
}

function Note({ quiet, children }: { quiet: boolean | undefined; children: string | undefined }) {
  return (
    <p class="field-note" aria-live={quiet ? undefined : 'polite'}>
      {children}
    </p>
  );
}

export function TermControls(props: TermControlsProps) {
  const { terms, notes, labels, poolChoiceOff, quietNotes, money, percent, onChange } = props;
  const lastCap = useRef(LESSON_DEAL.safeCapM!);
  if (terms.safeCapM !== null) lastCap.current = terms.safeCapM;

  function set<K extends keyof DealTerms>(key: K, value: DealTerms[K]) {
    onChange({ ...terms, [key]: value }, key);
  }
  const buttons = { less: labels.less, more: labels.more };

  return (
    <div class="terms">
      <div class="terms-wide">
        <RangeField
          {...buttons}
          label={labels.salePrice}
          min={0}
          max={100}
          step={0.5}
          tapStep={1}
          value={terms.salePriceM}
          format={money}
          onChange={(n) => set('salePriceM', n)}
        >
          <Note quiet={quietNotes}>{notes.salePriceM}</Note>
        </RangeField>
      </div>
      <div class="terms-group">
        <RangeField
          {...buttons}
          label={labels.safeCap}
          min={4}
          max={20}
          step={1}
          value={lastCap.current}
          format={money}
          off={terms.safeCapM === null ? labels.noCap : undefined}
          onChange={(n) => set('safeCapM', n)}
        >
          <label class="check">
            <input
              type="checkbox"
              checked={terms.safeCapM === null}
              onChange={(event) => set('safeCapM', event.currentTarget.checked ? null : lastCap.current)}
            />
            {labels.noCap}
          </label>
          <Note quiet={quietNotes}>{notes.safeCapM}</Note>
        </RangeField>
      </div>
      <div class="terms-group">
        <RangeField
          {...buttons}
          label={labels.pool}
          min={0}
          max={20}
          step={1}
          value={terms.poolPct}
          format={percent}
          onChange={(n) => set('poolPct', n)}
        >
          <Note quiet={quietNotes}>{notes.poolPct}</Note>
        </RangeField>
        <Choice
          label={labels.absorbedBy.label}
          options={[
            { value: 'existing', label: labels.absorbedBy.existing },
            { value: 'everyone', label: labels.absorbedBy.everyone },
          ]}
          value={terms.poolAbsorbedBy}
          note={<Note quiet={quietNotes}>{poolChoiceOff ?? notes.poolAbsorbedBy}</Note>}
          off={poolChoiceOff !== undefined}
          onChange={(value) => set('poolAbsorbedBy', value)}
        />
      </div>
      <div class="terms-group">
        <Choice
          label={labels.preference.label}
          options={[
            { value: 1, label: labels.preference.one },
            { value: 2, label: labels.preference.two },
          ]}
          value={terms.preferenceMultiple}
          note={<Note quiet={quietNotes}>{notes.preferenceMultiple}</Note>}
          onChange={(value) => set('preferenceMultiple', value)}
        />
        <Choice
          label={labels.participating.label}
          options={[
            { value: false, label: labels.participating.no },
            { value: true, label: labels.participating.yes },
          ]}
          value={terms.participating}
          note={<Note quiet={quietNotes}>{notes.participating}</Note>}
          onChange={(value) => set('participating', value)}
        />
      </div>
    </div>
  );
}

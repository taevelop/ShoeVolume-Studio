import { useState } from 'react';
import { planSize } from '../lib/physical-size';

export function PhysicalSize({ dimensions, scale, disabled, apply }: {
  dimensions?: readonly number[]; scale: number; disabled: boolean; apply: (scale: number) => void;
}) {
  const [value, setValue] = useState('');
  const length = Number(value);
  const plan = dimensions && planSize(dimensions, scale, length);
  const invalid = value !== '' && (!plan || length < 0.01);
  const blocked = disabled || !plan || invalid || Math.abs(plan.ratio - 1) < 1e-10;
  return <section className="inspector-section physical-size">
    <h2>실측 사이즈 설정 <span>mm</span></h2>
    <form onSubmit={e => {
      e.preventDefault();
      if (!blocked && plan) { apply(plan.nextScale); setValue(''); }
    }}>
      <label>목표 외곽 길이 (X)
        <input type="number" min="0.01" step="any" inputMode="decimal" placeholder="길이 입력"
          disabled={disabled || !dimensions?.[0]} value={value} aria-invalid={invalid}
          onChange={e => setValue(e.target.value)} />
      </label>
      <p>앞코와 뒤꿈치가 X축을 따라 놓인 상태에서 전체 길이를 입력하세요.</p>
      <div className="size-preview" aria-live="polite">
        <div><span>치수</span><span>현재</span><span>적용 후</span></div>
        {['길이 X','폭 Y','높이 Z'].map((label,i) => <div key={label}><span>{label}</span>
          <span>{dimensions?.[i].toFixed(2) ?? '—'}</span><strong>{plan && !invalid ? plan.next[i].toFixed(2) : '—'}</strong></div>)}
      </div>
      {invalid && <p role="alert">{length < 0.01 ? '0.01mm 이상 입력하세요.' : '전체 배율이 0.001~1000배가 되도록 길이를 조정하세요.'}</p>}
      <button className="button button-primary" type="submit" disabled={blocked}>비율 유지 적용{plan && !invalid ? ' · ' + (plan.ratio * 100).toFixed(2) + '%' : ''}</button>
    </form>
  </section>;
}

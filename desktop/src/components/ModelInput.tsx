import React, { useEffect, useId, useState } from 'react';
import type { CliModelList } from '../types';

interface Props {
  provider: string;
  value: string;
  onChange: (model: string) => void;
  className?: string;
}

/** Model field that offers the models the CLI itself reports; any other id can still be typed. */
export const ModelInput: React.FC<Props> = ({ provider, value, onChange, className = 'input' }) => {
  const listId = useId();
  const [list, setList] = useState<CliModelList | null>(null);

  useEffect(() => {
    let live = true;
    setList(null);
    window.nateroAPI
      .listModels?.(provider)
      .then((r) => live && setList(r))
      .catch(() => live && setList(null));
    return () => {
      live = false;
    };
  }, [provider]);

  const models = list?.models || [];
  const unknown = Boolean(value) && models.length > 0 && !models.some((m) => m.id === value);
  return (
    <>
      <input
        className={className}
        aria-label="Model"
        list={models.length ? listId : undefined}
        placeholder={models.length ? `CLI default · ${models.length} models` : 'CLI default'}
        value={value}
        spellCheck={false}
        onChange={(e) => onChange(e.target.value.trim())}
      />
      <datalist id={listId}>
        {models.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </datalist>
      {unknown && (
        <small className="field-warn" role="status">
          This CLI does not list that model. The agent may not start.
        </small>
      )}
    </>
  );
};

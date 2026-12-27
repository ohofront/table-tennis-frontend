"use client";

export function selectionState<T>(
  ids: T[],
  selected: T[],
  preserveHidden = false,
) {
  const visible = new Set(ids);
  const current = new Set(selected);
  const count = ids.filter((id) => current.has(id)).length;
  const all = count > 0 && count === ids.length;
  return {
    all,
    partial: count > 0 && !all,
    toggle: () => {
      if (!preserveHidden) return all ? [] : ids;
      return all
        ? selected.filter((id) => !visible.has(id))
        : Array.from(new Set([...selected, ...ids]));
    },
  };
}

export function SelectAll<T>({
  ids,
  selected,
  onChange,
  disabled,
  label,

  preserveHidden,
}: {
  ids: T[];
  selected: T[];
  onChange: (next: T[]) => void;
  disabled?: boolean;
  label?: string;

  preserveHidden?: boolean;
}) {
  const { all, partial, toggle } = selectionState(
    ids,
    selected,
    preserveHidden,
  );
  const action = [label, all ? "전체 해제" : "전체 선택"]
    .filter(Boolean)
    .join(" ");
  return (
    <label
      className="agot-check-label"
      style={{ minHeight: 24, whiteSpace: "nowrap" }}
    >
      <input
        type="checkbox"
        ref={(node) => {
          if (node) node.indeterminate = partial;
        }}
        aria-label={action}
        checked={all}
        disabled={disabled || !ids.length}
        onChange={() => onChange(toggle())}
      />
      {label}
    </label>
  );
}

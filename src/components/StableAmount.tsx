/** Both currency layouts reserve space; only the current amount is announced. */
export default function StableAmount({
  value,
  unit,
  alternatives,
  motionKey,
  numberClassName = "",
  unitClassName = "",
  className = "",
}: {
  value: string;
  unit: string;
  alternatives: readonly { value: string; unit: string }[];
  motionKey: string;
  numberClassName?: string;
  unitClassName?: string;
  className?: string;
}) {
  return (
    <span className={`stable-amount ${className}`}>
      {alternatives.map((amount) => (
        <span
          key={amount.unit}
          aria-hidden="true"
          className="stable-amount-measure stable-amount-line"
        >
          <strong className={numberClassName}>{amount.value}</strong>
          <span className={unitClassName}>{amount.unit}</span>
        </span>
      ))}
      <span
        key={`value-${motionKey}`}
        className="stable-amount-value stable-amount-line"
      >
        <strong data-swap-value="" className={numberClassName}>
          {value}
        </strong>
        <span className={unitClassName}>{unit}</span>
      </span>
    </span>
  );
}

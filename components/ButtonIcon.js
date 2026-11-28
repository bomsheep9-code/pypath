export default function ButtonIcon({ name, size = 22, className = "" }) {
  return (
    <img
      src={`/icons/${name}.svg`}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      className={`btnIcon ${className}`.trim()}
    />
  );
}

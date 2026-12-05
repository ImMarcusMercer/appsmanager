import Link from "next/link";
export function FindMark() {
  return (
    <img src="/find-logo.svg" width={32} height={32} alt="" aria-hidden="true"/>
  );
}
export function Brand({ showName = false }: { showName?: boolean }) {
  return (
    <Link className="brand" href="/" aria-label="FIND home">
      <span className="brand-icon">
        <FindMark />
      </span>
      {showName && <span>FIND</span>}
    </Link>
  );
}

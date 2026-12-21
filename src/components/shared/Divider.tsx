export function Divider({ vertical = false }: { vertical?: boolean }) {
  if (vertical) {
    return (
      <div className="absolute right-0 top-0 bottom-0 w-px bg-gradient-to-b from-transparent via-zinc-800 to-transparent" />
    );
  }
  return (
    <div className="flex items-center w-full">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-zinc-800 to-transparent" />
    </div>
  );
}

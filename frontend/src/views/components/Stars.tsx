export function Stars({ count, max = 5, size = 'text-lg' }: { count: number; max?: number; size?: string }) {
  return (
    <span className={`whitespace-nowrap ${size}`} aria-label={`${count} étoile${count > 1 ? 's' : ''} sur ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={i < count ? '' : 'opacity-20 grayscale'}>
          ⭐
        </span>
      ))}
    </span>
  );
}

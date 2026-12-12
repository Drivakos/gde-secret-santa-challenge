const BULB_COLORS = ['#FF4D5E', '#F2C14E', '#4FD1A5', '#6EB6FF', '#FF9F43'];
const BULB_COUNT = 34;

const BULBS = Array.from({ length: BULB_COUNT }, (_, i) => {
  const color = BULB_COLORS[i % BULB_COLORS.length];
  return {
    color,
    sag: Math.round(Math.sin(((i % 6) / 5) * Math.PI) * 10),
    delay: `${((i * 0.37) % 1.6).toFixed(2)}s`,
    // Fewer bulbs on small screens keeps them from crowding.
    hideOnMobile: i % 2 === 1,
  };
});

export function StringLights() {
  return (
    <div aria-hidden="true" className="relative h-[34px] border-t-[3px] border-wire overflow-hidden">
      <div className="flex justify-between px-3">
        {BULBS.map((b, i) => (
          <div
            key={i}
            className={b.hideOnMobile ? 'hidden sm:block' : ''}
            style={{ transform: `translateY(${b.sag}px)` }}
          >
            <div className="mx-auto h-1.5 w-1.5 rounded-[2px] bg-socket" />
            <div
              className="twinkle h-[17px] w-3"
              style={{
                borderRadius: '50% 50% 50% 50% / 60% 60% 40% 40%',
                background: b.color,
                boxShadow: `0 0 12px 3px ${b.color}88`,
                animationDelay: b.delay,
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

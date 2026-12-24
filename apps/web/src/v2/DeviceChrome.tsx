/**
 * Device chrome reproduced from the FigCraft design: an iOS-style status bar
 * (9:41) and home indicator. In an installed PWA the real OS chrome is used
 * instead and these elements are hidden via CSS.
 */
export function DeviceStatusBar() {
  return (
    <div className="device-status" aria-hidden="true">
      <span className="device-status__time">9:41</span>
      <svg
        className="device-status__signal"
        width="11"
        height="8.2592"
        viewBox="0 0 11 8.2592"
        fill="none"
      >
        <path
          d="M0 8.25V5.5M3.6667 8.25V2.75M7.3333 8.25V0M11 8.25V8.2592"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
      <svg
        className="device-status__wifi"
        width="14.1667"
        height="10.0002"
        viewBox="0 0 14.1667 10.0002"
        fill="none"
      >
        <path
          d="M7.0708 10.0002H7.0792M4.7142 7.6435C6.0158 6.3423 8.1258 6.3423 9.4275 7.6435M2.3567 5.286C3.6069 4.0357 5.3027 3.3333 7.0708 3.3333C8.839 3.3333 10.5347 4.0357 11.785 5.286M0 2.9294C3.905 -0.9765 10.2367 -0.9765 14.1667 2.9294"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <svg
        className="device-status__battery"
        width="14.6667"
        height="9.1667"
        viewBox="0 0 14.6667 9.1667"
        fill="none"
      >
        <path
          d="M1.8333 0H11.9167C12.9292 0 13.75 0.8208 13.75 1.8333V2.2917C13.75 2.5448 13.9552 2.75 14.2083 2.75C14.4614 2.75 14.6667 2.9552 14.6667 3.2083V5.9583C14.6667 6.2114 14.4614 6.4167 14.2083 6.4167C13.9552 6.4167 13.75 6.6219 13.75 6.875V7.3333C13.75 8.3458 12.9292 9.1667 11.9167 9.1667H1.8333C0.8208 9.1667 0 8.3458 0 7.3333V1.8333C0 0.8208 0.8208 0 1.8333 0Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M2.75 2.75V6.4167M5.5 2.75V6.4167M8.25 2.75V6.4167"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function HomeIndicator() {
  return <div className="home-indicator" aria-hidden="true" />;
}

export function DeviceChrome() {
  return (
    <>
      <DeviceStatusBar />
      <HomeIndicator />
    </>
  );
}

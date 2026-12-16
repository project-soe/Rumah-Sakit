"use client";

import { useEffect, useRef } from "react";

export function IntroOpening() {
  const introRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const intro = introRef.current;
    if (!intro) return;

    try {
      if (window.sessionStorage.getItem("susa-opening-seen") === "1") {
        intro.remove();
        return;
      }
    } catch {
      // Storage can be unavailable in private/restricted browsing modes.
    }

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let removed = false;
    const finish = () => {
      if (removed) return;
      removed = true;
      try { window.sessionStorage.setItem("susa-opening-seen", "1"); } catch {
        // The intro still works when session storage is blocked.
      }
      intro.classList.add("is-done");
      window.setTimeout(() => intro.remove(), reduced ? 150 : 700);
    };
    const skip = (event: Event) => {
      if ((event.target as HTMLElement).closest("button")) event.stopPropagation();
      finish();
    };
    intro.addEventListener("click", skip);
    const timer = window.setTimeout(finish, reduced ? 650 : 2200);

    return () => {
      window.clearTimeout(timer);
      intro.removeEventListener("click", skip);
    };
  }, []);

  return (
    <div ref={introRef} className="susa-opening" role="status" aria-label="Susa.Sosa">
      <div className="susa-opening__content">
        <svg className="susa-opening__logo" viewBox="260 220 500 620" aria-hidden="true">
          <g fill="currentColor">
            <path d="M700 362C655 288 585 245 495 245C385 245 305 305 305 385C305 445 335 485 390 515L545 608L612 598C560 545 495 505 432 468L400 447C375 428 365 408 365 385C365 335 420 300 500 300C560 300 610 335 640 388Z"/>
            <path d="M515 462C630 465 718 535 718 640C718 740 640 818 515 818C420 818 345 775 305 708L365 687C405 745 455 758 515 758C600 758 657 710 657 640C657 595 635 560 610 535Z"/>
            <path d="M400 447C450 400 520 375 570 392C595 400 608 412 612 422C560 415 500 410 432 468Z"/>
            <path d="M525 592L614 596L600 610L545 612Z"/>
            <path d="M318 618L352 596C400 630 440 645 478 640C505 636 525 625 543 610L612 598C580 645 530 680 465 680C410 680 360 655 318 618Z"/>
          </g>
        </svg>
        <p className="susa-opening__name">Susa.Sosa</p>
        <p className="susa-opening__caption">Digital experience</p>
      </div>
      <button className="susa-opening__skip" type="button">Lewati</button>
      <style>{`
        .susa-opening{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;overflow:hidden;background:#0b0b0c;color:#f5f5f5;opacity:1;visibility:visible;transition:opacity .65s cubic-bezier(.22,1,.36,1),visibility .65s}
        .susa-opening.is-done{opacity:0;visibility:hidden;pointer-events:none}
        .susa-opening__content{display:grid;justify-items:center;text-align:center;padding:24px}
        .susa-opening__logo{width:clamp(92px,22vw,148px);height:auto;color:#d5b36b;filter:drop-shadow(0 0 24px #d5b36b55);animation:susa-opening-pop 1.4s cubic-bezier(.2,.8,.2,1) both}
        .susa-opening__name{margin:22px 0 0;color:#f5f5f5;font:600 18px/1.3 system-ui,sans-serif;letter-spacing:.28em;text-transform:uppercase;animation:susa-opening-fade .8s .45s both}
        .susa-opening__caption{margin:10px 0 0;color:#b7a783;font:500 10px/1.5 system-ui,sans-serif;letter-spacing:.24em;text-transform:uppercase;animation:susa-opening-fade .8s .7s both}
        .susa-opening__skip{position:absolute;top:max(18px,env(safe-area-inset-top));right:18px;border:1px solid #ffffff35;border-radius:999px;padding:9px 14px;background:#ffffff0d;color:#fff;font:500 12px system-ui,sans-serif;cursor:pointer}
        .susa-opening__skip:focus-visible{outline:2px solid #d5b36b;outline-offset:3px}
        @keyframes susa-opening-pop{from{opacity:0;transform:scale(.72) rotate(-7deg)}to{opacity:1;transform:none}}
        @keyframes susa-opening-fade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
        @media(prefers-reduced-motion:reduce){.susa-opening__logo,.susa-opening__name,.susa-opening__caption{animation:none}.susa-opening{transition-duration:.12s}}
      `}</style>
    </div>
  );
}

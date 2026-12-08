import { Icon } from "../ui/Icon.tsx";
import { camera, clock, location } from "../ui/icons.ts";
import { Sheet } from "../ui/Sheet.tsx";

type WelcomeSheetProps = { onJoin: () => void };

const STEPS = [
  { icon: location, text: "See where they're sharing rice? Pin it" },
  { icon: camera, text: "Add a note or photo, like which hall" },
  { icon: clock, text: "It stays up for one hour, then it's gone" },
];

/** The first thing a new visitor sees, over a blurred map. */
export function WelcomeSheet({ onJoin }: WelcomeSheetProps) {
  return (
    <Sheet title="Omo, na convo rice." onClose={onJoin} className="welcome">
      <p className="welcome-lead">
        Oh yeah, join the kaba. <span>Alpha no gatekeep. You self add as you dey take benefit.</span>
      </p>
      <ul className="welcome-steps">
        {STEPS.map((step) => (
          <li key={step.text}>
            <span className="welcome-step-icon">
              <Icon icon={step.icon} size={18} />
            </span>
            {step.text}
          </li>
        ))}
      </ul>
      <button type="button" className="button button--primary" onClick={onJoin}>
        Join the kaba
      </button>
    </Sheet>
  );
}

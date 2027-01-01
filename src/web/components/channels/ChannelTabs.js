import { useRef } from "react";
import { GroupIcon, VirtualIcon } from "@/components/ui/icons";

export function ChannelTabs({
  setActiveChannel,
  setPendingCopy,
  activeChannel,
  tabsId,
}) {
  const tabRefs = useRef({});

  const selectChannel = (nextChannel, { focus = false } = {}) => {
    setActiveChannel(nextChannel);
    setPendingCopy(null);
    if (focus) tabRefs.current[nextChannel]?.focus();
  };

  const handleTabKeyDown = (event) => {
    const channels = ["inperson", "virtual"];
    const currentIndex = channels.indexOf(activeChannel);
    let nextIndex;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % channels.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + channels.length) % channels.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = channels.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    selectChannel(channels[nextIndex], { focus: true });
  };

  const tabs = [
    { key: "inperson", label: "In person", Icon: GroupIcon },
    { key: "virtual", label: "Virtual", Icon: VirtualIcon },
  ];

  return (
    <ul
      className="nav nav-pills schedule-channel-tabs"
      role="tablist"
      aria-label="Schedule channel"
    >
      {tabs.map(({ key, label, Icon }) => (
        <li className="nav-item" role="presentation" key={key}>
          <button
            type="button"
            role="tab"
            className={`nav-link${activeChannel === key ? " active" : ""}`}
            id={`${tabsId}-${key}-tab`}
            aria-controls={`${tabsId}-${key}-panel`}
            aria-selected={activeChannel === key}
            tabIndex={activeChannel === key ? 0 : -1}
            ref={(node) => {
              tabRefs.current[key] = node;
            }}
            onClick={() => selectChannel(key)}
            onKeyDown={handleTabKeyDown}
          >
            <Icon aria-hidden="true" />
            {label}
          </button>
        </li>
      ))}
    </ul>
  );
}

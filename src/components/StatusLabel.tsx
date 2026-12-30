import type { TopicStatus } from "../types.ts";

interface StatusLabelProps {
  status: TopicStatus;
}

export function StatusLabel({ status }: StatusLabelProps) {
  if (status === "Weak") {
    return (
      <span className="inline-flex items-center rounded border border-[#E7D4C3] bg-[#FBF4EE] px-2 py-0.5 text-xs font-medium text-[#9A5B25] dark:border-[#5D3F24] dark:bg-[#332418] dark:text-[#DEA471] whitespace-nowrap shrink-0">
        Weak
      </span>
    );
  }
  if (status === "Okay") {
    return (
      <span className="inline-flex items-center rounded border border-[#E5DBC0] bg-[#FAF6EB] px-2 py-0.5 text-xs font-medium text-[#826927] dark:border-[#544726] dark:bg-[#2F2919] dark:text-[#D9C07C] whitespace-nowrap shrink-0">
        Okay
      </span>
    );
  }
  if (status === "Strong") {
    return (
      <span className="inline-flex items-center rounded border border-[#D4E2D3] bg-[#F1F6F0] px-2 py-0.5 text-xs font-medium text-[#467045] dark:border-[#344C33] dark:bg-[#1E2B1E] dark:text-[#8FB88E] whitespace-nowrap shrink-0">
        Strong
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded border border-[#E7CECC] bg-[#FBF1F1] px-2 py-0.5 text-xs font-medium text-[#963F3C] dark:border-[#593130] dark:bg-[#311F1F] dark:text-[#DC9390] whitespace-nowrap shrink-0">
      Not started
    </span>
  );
}

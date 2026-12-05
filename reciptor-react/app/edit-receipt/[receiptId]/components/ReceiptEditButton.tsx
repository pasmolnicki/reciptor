import { Button, Icon } from "@/components";

type ReceiptEditButtonProps = {
  label: string;
  expanded: boolean;
  onClick: () => void;
};

export default function ReceiptEditButton({
  label,
  expanded,
  onClick,
}: ReceiptEditButtonProps) {
  const action = expanded ? `Close ${label} editor` : `Edit ${label}`;

  return (
    <Button
      variant="subtle"
      size="sm"
      onClick={onClick}
      aria-label={action}
      aria-expanded={expanded}
      title={action}
      className="h-8 w-8 shrink-0 rounded-md p-0"
    >
      {expanded ? <Icon name="close" size={16} /> : <Icon name="edit" size={16} />}
    </Button>
  );
}

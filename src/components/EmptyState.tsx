import { Link } from "@tanstack/react-router";

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: { label: string; to: string };
}) {
  return (
    <div className="text-center py-16 animate-fade-in">
      <h3 className="text-base font-medium text-foreground">{title}</h3>
      <p className="mt-2 text-sm text-muted-foreground max-w-sm mx-auto">{description}</p>
      {action && (
        <Link
          to={action.to}
          className="inline-flex mt-6 items-center justify-center px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

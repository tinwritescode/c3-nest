import { Button } from '@c3/web-ui/button';
import { ErrorPage } from '@c3/web-ui/error-page';
import { Link } from '@tanstack/react-router';

export function NotFound() {
  return (
    <ErrorPage title="Page not found" description="The address may be wrong, or the page is gone.">
      <Button asChild variant="outline">
        <Link to="/notes">Go to your Notes</Link>
      </Button>
    </ErrorPage>
  );
}

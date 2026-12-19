import { createFileRoute } from '@tanstack/react-router'
import { pageData } from '../lib/page'
import { Participant } from '../Participant'
export const Route = createFileRoute('/receipt')({
  loader: pageData,
  staleTime: Infinity,
  component: () => <Participant page={Route.useLoaderData()} manage={true} />,
})

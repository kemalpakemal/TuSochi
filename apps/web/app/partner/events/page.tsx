import { StaffPanel } from "../../../components/StaffPanel";
export const metadata = { title: "Мероприятия заведения" };
export default function VenueEvents() {
  return <StaffPanel role="partner" eventsOnly />;
}

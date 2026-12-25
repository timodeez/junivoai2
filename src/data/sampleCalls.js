import { koreanScenarios } from './sampleCalls.ko.js';

// Editorial scenarios for the public site. Keep client settings and the agent
// rulebooks on the server. Every handoff describes the team's next action.
export const scenarios = {
  'luxury-car-rental': [
    ['Weekend rental', 'Check the exact car, dates and driver requirements before quoting.'],
    ['Specific color', 'Can you guarantee the red one?', 'The fleet team has to check that exact car. Would another color work if it’s out?', 'Note the preferred color and any acceptable alternatives.'],
    ['Extend a rental', 'I need to keep the car until tomorrow.', 'The team needs to approve the extension. What time is the car due back?', 'Flag the return deadline and verify the extension before changing the agreement.'],
  ],
  chauffeur: [
    ['Airport pickup', 'Confirm flight details, arrival time, passenger count and luggage with dispatch.'],
    ['Group ride', 'There are six of us with ski bags.', 'How many large bags will you bring?', 'Have dispatch check capacity before choosing a vehicle.'],
    ['Delayed flight', 'My flight is delayed and I already booked.', 'What’s the updated arrival time on your flight notice?', 'Prioritize the existing reservation and verify the revised pickup.'],
  ],
  'private-jet-charter': [
    ['Flight request', 'Confirm routing, passenger count and operator availability before quoting.'],
    ['Baggage', 'Can we bring four sets of golf clubs?', 'The team can check the luggage space for your trip. How many people are flying?', 'Check the cabin and baggage requirements with the operator.'],
    ['Trip change', 'Can we add a stop to our itinerary?', 'The charter team would need to approve that change. Which airport are you considering?', 'Ask the trip coordinator to review routing and cost.'],
  ],
  'yacht-charter': [
    ['Birthday charter', 'Check vessel capacity, dates and crew availability.'],
    ['Guest count', 'Four more people want to join us.', 'How many guests would that bring you to in total?', 'Check the vessel’s guest limit before changing the booking.'],
    ['Weather', 'What happens if it rains on Saturday?', 'The charter team can check the weather policy for your trip. Is it already booked?', 'Confirm weather decisions and cancellation terms with the operator.'],
  ],
  'event-venue': [
    ['Wedding date', 'Check the date, event size and room availability.'],
    ['Outside catering', 'My family wants to bring our own caterer.', 'Our events team can check the vendor policy. What kind of event are you planning?', 'Verify any vendor restrictions before promising an exception.'],
    ['Site tour', 'Can my partner and I tour the space?', 'Which day would work well for you both?', 'Send the tour preference to the coordinator for confirmation.'],
  ],
  'med-spa': [
    ['First visit', 'Confirm the consultation window and approved menu pricing.'],
    ['Package price', 'Does that price cover all three visits?', 'Which package are you looking at?', 'Match the exact package with the published total or ask staff for a quote.'],
    ['Care question', 'Can I get this treatment before my event?', 'A clinician can help with timing. Would you like to request a call from the care team?', 'Leave individual treatment advice to the clinician.'],
  ],
  'cosmetic-surgery': [
    ['Consultation', 'Route candidacy questions to the clinical team.'],
    ['Fee question', 'Can you quote me a final price right now?', 'The coordinator can explain how estimates work. Would you like to request a call?', 'Request an estimate without promising a price.'],
    ['Return call', 'I missed a call from the surgery coordinator.', 'Would you like to request another call from the coordinator?', 'Verify the caller privately before discussing the visit.'],
  ],
  dental: [
    ['Urgent request', 'Follow the practice’s urgent protocol before routine scheduling.'],
    ['Cleaning', 'Do you have a Saturday cleaning for a new patient?', 'I can take a request. Is there a particular Saturday you have in mind?', 'Check the schedule and new-patient requirements.'],
    ['Insurance', 'Will my insurance cover the whole visit?', 'The office needs to verify your benefits. Would you like them to follow up?', 'Use the approved verification channel. Coverage stays unconfirmed.'],
  ],
  veterinary: [
    ['Urgent call', 'Use the hospital’s approved emergency instructions without delaying for routine intake.'],
    ['New pet', 'Do you see new patients for wellness visits?', 'What kind of pet would you like to bring in?', 'Verify species, service and appointment availability.'],
    ['Records', 'Can I get my dog’s vaccination record?', 'The hospital can verify the record request. Have you visited us before?', 'Verify ownership before releasing records.'],
  ],
  'senior-care': [
    ['Care inquiry', 'Arrange a conversation with a care coordinator.'],
    ['Weekend help', 'Can someone come on Sundays?', 'The coordinator can check Sunday staffing. Which city would the visits be in?', 'Confirm service area and staffing before committing to a shift.'],
    ['Existing visit', 'We need to change tomorrow’s visit.', 'What time is the visit currently scheduled for?', 'Flag the current visit for scheduling staff.'],
  ],
  'funeral-home': [
    ['First call', 'Use the family’s preferred contact method and the director’s approved process.'],
    ['Planning ahead', 'I want to plan ahead for myself.', 'Would you like to speak with a director about the options?', 'Arrange a planning conversation at the caller’s pace.'],
    ['Service details', 'Is the service open to everyone?', 'The director can confirm what the family has chosen to share. Which service are you asking about?', 'Share only details approved for public release.'],
  ],
  'personal-injury-law': [
    ['New inquiry', 'Send a limited intake request to the firm for review.'],
    ['Deadline', 'There’s a date coming up on a letter I received.', 'What date is printed on the letter?', 'Flag the stated deadline. Leave interpretation and representation to the firm.'],
    ['Case update', 'Can you tell me how my case is going?', 'The office will need to verify your identity. Which team were you trying to reach?', 'Route privately without confirming a case exists.'],
  ],
  'criminal-defense': [
    ['Urgent inquiry', 'Prioritize the on-call team and avoid collecting incident details.'],
    ['Hearing', 'My court date is tomorrow. Can you take my case?', 'I can flag the timing, but I can’t confirm representation. Which court is it?', 'Prioritize the reported hearing for attorney review.'],
    ['Fees', 'How much would a lawyer cost?', 'The office can explain fees. Would you like to request a call without discussing the details here?', 'Ask the firm to explain fees without promising a result.'],
  ],
  'hvac-plumbing': [
    ['AC repair', 'Verify the service area and trade before dispatch.'],
    ['Estimate', 'How much for a new water heater?', 'A technician would need to check the scope. Is this a replacement?', 'Request an estimate with the job type and site constraints.'],
    ['Return visit', 'The issue came back after yesterday’s repair.', 'Is there an immediate safety concern?', 'Follow the safety protocol first, then flag a repeat issue for dispatch.'],
  ],
  'water-restoration': [
    ['Water damage', 'Prioritize safety and urgent dispatch review.'],
    ['Insurance', 'Will insurance take care of the entire bill?', 'Only your insurer can confirm coverage. Would you like our team to explain the estimate process?', 'Separate the site estimate from any coverage decision.'],
    ['Follow-up', 'When will the drying equipment be picked up?', 'The project team can confirm the pickup. Is there already a visit scheduled?', 'Verify the project and next visit before confirming timing.'],
  ],
  roofing: [
    ['Storm damage', 'Review the property location and urgency before scheduling.'],
    ['Replacement', 'Could I get an estimate for a new roof?', 'Which city is the property in?', 'Verify the service area and arrange an estimate request.'],
    ['Existing quote', 'Can I change the color on my quote?', 'Which color are you considering?', 'Have the estimator check material availability and revised pricing.'],
  ],
  'property-management': [
    ['Urgent repair', 'Apply the building’s emergency routing procedure.'],
    ['Showing', 'Can I tour a two-bedroom this weekend?', 'Which property are you interested in?', 'Send the requested unit type and time window to leasing.'],
    ['Existing repair', 'My maintenance request is still open.', 'Has the issue become urgent since you reported it?', 'Prioritize new safety concerns and check the existing work order.'],
  ],
  'real-estate': [
    ['Tour request', 'Verify the listing, access and preferred showing time.'],
    ['Home value', 'How much could I sell my place for?', 'An agent can prepare a market review. Which city is the property in?', 'Record the seller’s preferred timeline for a consultation.'],
    ['Listing price', 'I saw two different prices online. Which is right?', 'The listing team can verify the price. Which property are you looking at?', 'Confirm the current listing before quoting a price.'],
  ],
};

export function examplesFor(industry, lang = 'en') {
  const library = lang === 'ko' ? koreanScenarios : scenarios;
  return library[industry.id].map(([label, first, reply, handoff], index) => ({
    label,
    lines: index === 0 ? industry.sampleCall : [{who:'caller',text:first},{who:'agent',text:reply}],
    next: index === 0 ? first : handoff,
  }));
}

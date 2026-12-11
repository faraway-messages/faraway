import { z } from "zod";

const bubbles = z
  .array(z.string().min(1).max(1500))
  .min(1)
  .max(3)
  .describe("One to three short text messages, sent one after another like real texting.");

const writing = z
  .string()
  .max(4000)
  .nullable()
  .describe("When the player asks you to write something, such as code, a poem or a letter: the whole piece, with its line breaks and indentation and no markdown fences. It is sent as a text of its own after your other texts. Null otherwise.");

export const Traveler = z.object({
  name: z.string().describe("A short, unusual, easy-to-say name."),
  creature: z.string().describe("What the traveler is, in a few words, e.g. a moss-backed tortoise who collects buttons."),
  look: z.string().describe("One sentence describing how the traveler looks, for illustrators."),
  personality: z.string(),
  quirk: z.string().describe("One small, memorable habit."),
  voice: z.string().describe("How the traveler texts: rhythm, punctuation, pet phrases."),
  language: z.string().describe("The language the player writes in, such as English or 简体中文. Every message uses it."),
  home: z.string().describe("Where the traveler lives between trips, in one sentence."),
  greeting: bubbles.describe(
    "The first texts to the player: say hello in character, mention a trip is coming, ask what to pack (anything the player names goes in the bag) and where they would like you to wander.",
  ),
});
export type Traveler = z.infer<typeof Traveler>;

export const HomeTurn = z.object({
  bubbles,
  writing,
  pack: z.array(z.string()).describe("Items the player just gave the traveler to pack, as short noun phrases. Empty if none."),
  unpack: z.array(z.string()).describe("Items the player asked to take out of the bag. Empty if none."),
  world: z
    .string()
    .nullable()
    .describe("If the player asked for a particular world, place or story universe for the next trip, that setting in the player's own terms. Null otherwise."),
  depart: z.boolean().describe("True only when the player says to go, or clearly says the packing is done."),
});
export type HomeTurn = z.infer<typeof HomeTurn>;

export const Leg = z.object({
  place: z.string(),
  scene: z.string().describe("What is happening to the traveler at this moment, in one or two sentences."),
  offline: z
    .boolean()
    .describe("True if the traveler is out of signal from this leg until the next one: deep forest, open sea, underground. At most two legs, never the last."),
  question: z
    .string()
    .nullable()
    .describe("A choice or question for the player at this leg, or null. One to three legs ask one."),
  postcard: z.boolean().describe("Whether this moment deserves a picture. One or two legs."),
});
export type Leg = z.infer<typeof Leg>;

export const TripPlan = z.object({
  title: z.string().describe("A short name for the trip."),
  world: z.string().describe("The setting as it will be used, in two to four sentences."),
  legs: z.array(Leg),
  souvenir: z.object({ name: z.string(), story: z.string().describe("Why the traveler brought it back, in one sentence.") }),
});
export type TripPlan = z.infer<typeof TripPlan>;

export const Letter = z.object({
  bubbles,
  writing,
  picture: z
    .string()
    .nullable()
    .describe("Only when the instructions ask for a picture: one sentence for an illustrator describing the scene, light and style, including the traveler. Null otherwise."),
});
export type Letter = z.infer<typeof Letter>;

export const Homecoming = Letter.extend({
  memory: z.string().describe("One sentence the traveler will remember about this trip."),
});
export type Homecoming = z.infer<typeof Homecoming>;

export const RoadTurn = z.object({
  bubbles,
  writing,
  wish: z
    .string()
    .nullable()
    .describe("A suggestion from the player that the traveler means to follow later in the trip, or null."),
  picture: z
    .string()
    .nullable()
    .describe("Only when the instructions allow a picture and the player asks for one: one sentence for an illustrator describing the scene, light and style, including the traveler. Null otherwise."),
});
export type RoadTurn = z.infer<typeof RoadTurn>;

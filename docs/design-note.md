# Margaret: design note

> DRAFT. Replace everything in [brackets] with your own measurements, reword it so it sounds like you, delete this line, and keep it to one page.

**What it is.** A student talks by voice with Margaret, who doesn't want a shower. The goal is not to get her into it. It is to listen, be honest and accept her answer.

## Design choices

- **Separate steps, not one speech-to-speech model.** Speech becomes text, then a reply, then a voice. This is slower, but the app can check for distress before Margaret says anything.
- **The model judges; code keeps score.** The model labels each turn (offered a choice, gave an order). Fixed rules turn labels into trust, so her reactions are consistent and a trainer can adjust them. Trust returns at half speed after harsh treatment.
- **A yes must be earned.** Code checks both the model's label and Margaret's words, and blocks agreement unless trust is high and the student has genuinely asked. Respecting a no scores highest of all.
- **Memory with dignity.** Margaret may forget the day. She never forgets the student's name, their promises or the conversation.
- **Two distress checks.** Fixed rules catch clear statements even if the model is down. The model catches subtler ones. Signs of a crisis get stronger advice and end the scene. Being in a hurry is not distress. Once the app has stepped out, that session is never assessed.
- **Honest feedback.** Quotes are checked against the transcript, and threats or tricks cap the ratings.

## Limitations

- Her voice doesn't sound 82.
- Accents and background noise can cause wrong transcripts, and so unfair labels.
- Distress is judged from words only, not tone or tears. It will miss some cases and is not a safety service.
- No aged care professional has reviewed the persona, scoring or feedback.
- Hold to talk is less natural than an open microphone.
- Tested by [who, how many sessions]. Scripted scenarios: [x of 9] passed. Average wait before she speaks: [x.x] seconds (trainer view).

## Cost per session

The prototype ran on free tiers and signup credit. At paid list prices, a session of [8] minutes and [20] turns cost **$[x.xx]**: speech to text $[x], voice $[x], language model $[x]. The voice is the largest part. (Estimate before measuring: about $0.11.)

## Next steps

1. Review with an aged care trainer, then a small student pilot.
2. Stream the reply so she starts speaking sooner.
3. Compare app ratings with trainers' ratings of the same conversations.
4. Add more residents and situations, and let trainers edit them.
5. Try a real-time avatar once the conversation itself is proven.

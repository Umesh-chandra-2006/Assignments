# Margaret: design note

A student talks by voice with Margaret, a fictional 82-year-old who doesn't want a shower. The goal is not to get her into it. It is to listen, be honest and accept her answer.

## Design choices

- **Separate steps, not one speech-to-speech model.** Speech becomes text, then a reply, then a voice. This is slower, but the app can check for distress before Margaret says anything.
- **The model judges, code keeps score.** The model labels each turn (offered a choice, gave an order). Fixed rules turn the labels into a trust score, so her reactions are consistent and easy to adjust. After harsh treatment, trust comes back at half speed.
- **A yes must be earned.** Code blocks her from agreeing unless trust is high and the student has really asked. Respecting a no earns the most trust.
- **Memory with dignity.** Margaret may lose track of the day, but she is told to keep hold of the student's name, their promises and the conversation.
- **Two distress checks.** Fixed rules catch clear statements even if the model is down, and the model looks for subtler ones. The app then leaves the role, points to a trainer and does not mark the session.
- **Honest feedback.** Quotes are checked against what the student said, and threats or tricks limit the ratings.

## Limitations

- I tested with scripted text, a computer-generated voice and four short sessions (14 turns) with my own voice. No aged care students have used it, and no aged care professional has reviewed it.
- All 9 scripted scenarios passed in the last full run, but the model's words change each time, so a pass is not a guarantee.
- There is a wait before she speaks. It averaged 7.6 seconds in my own sessions (8 replies, 4.0 to 10.3). I then made her voice play as it arrives, and two test turns with a computer-generated voice took 4.2 and 4.4 seconds.
- Speech to text makes mistakes. When I said "shower", it once heard "show". Accents and noise could make this worse and lead to unfair labels.
- Distress is judged from words only, not tone or tears. It will miss some cases and is not a safety service.
- Her voice doesn't sound 82, and hold to talk is less natural than an open microphone.

## Cost per session

A 12-turn test with a computer-generated voice, including feedback, cost about **$0.05** at paid list prices (checked 25 December 2026): voice $0.035, language model $0.010 and speech to text $0.006. My own session of 6 turns, about 2 minutes, cost $0.024. Her voice is about two thirds of the cost, so shorter replies or a cheaper voice would save the most. Hosting is not included.

## Next steps

1. Review it with an aged care trainer, then run a small student pilot.
2. Shorten the wait further, for example by streaming the model's reply as well as her voice.
3. Compare the app's ratings with trainers' ratings of the same conversations.
4. Add more residents and situations that trainers can edit.

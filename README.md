# openbot
A Discord bot for interacting with coding agents like opencode and more

Purpose:
When working with clients over Discord, they of course request changes. But I'm always working on another task. I'd like a way to trigger an agent to create a first draft that I can pick up later.

First goal:
A /new command that takes in params like the base task prompt, how many messages of the conversation for context, repo (with a default somehow), and branch to start from. These params will be sent to a small model to craft the task prompt and conversation context into a final prompt for the agent.

Agents:
I named it openbot in reference to [opencode](https://opencode.ai/), but I'll be starting with the [Google Jules API](https://developers.google.com/jules/api), as it will be much quicker to get started due to its built-in features. In the future, I want to support the opencode server, Cursor background agents, Codex Cloud, etc.

Inspiration:
Before starting this, I did some research and found [remorses/kimaki](https://github.com/remorses/kimaki), which already uses opencode but isn't quite the implementation I had envisioned.
And I'm using [this](https://github.com/MastiDev/Discord.js-Advanced-Command-Handler) Discord bot template. It's a bit overkill, but I'll grow into it eventually.





..and yes i'll be using ai to help me develop this. i don't have all the time in the world!

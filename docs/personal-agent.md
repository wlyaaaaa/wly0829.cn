# Personal Agent 是什么？从一张微信里的扫描件说起

[吴乐阳](https://wly0829.cn/)（[wlyaaaaa](https://github.com/wlyaaaaa)） · [Read in English](#what-is-a-personal-agent-a-scanned-notice-in-a-wechat-group)

我说的 [personal agent（个人智能体）](https://wly0829.cn/principles/)，是能按我的交代，用我的工具替我办事、再把结果核实给我看的 AI。拿一张活动通知来说，哪天去、上几楼，它可以帮我查清。去不去、让不让它替我报名，由我定。

下面假设读书会在微信群里发了一张扫描件。用这个例子，看看从收到图到回一条微信，哪几步最容易弄错。

> 帮我看一下读书会群里今天发的通知。分享会几点开始，在哪儿，最晚什么时候得回？先拟一句报名的话，别发。

## 两个日期，一横之差

在我的电脑上，[WeChatDirect（微信收发室）](https://wly0829.cn/wechat-direct/project.html) 能按群和时间找消息，带回图片、发言人和每条回复引用的原话。先找到发通知的那条消息，打开它附的图，再看组织者后来有没有更正。

图上的小字交给 [LocalOCR（识字放大镜）](https://wly0829.cn/localocr/project.html) 在本机读。它逐页检查，碰上字迹太淡、识别把握低的页，会换模型重读。AI 也[单独看一遍图](https://wly0829.cn/localocr/localocr.html)，把两边读得不一样的地方挑出来。

假设这张纸上有两处要核对。

| 看到的字 | 怎么核对 |
| --- | --- |
| 5 月 14 日 18:00，5 月 16 日 14:00 | 把每个日期左边的几个字一起读出来。前一行写「报名截止」，后一行才是「分享会开始」。 |
| 文化馆二楼东厅，还是三楼东厅？ | 「三」中间那一横太淡。群里另有一句「在三楼」，得查它引用的消息，确认组织者说的是这场分享会。 |

如果那句「在三楼」回的是另一场活动，就只能先报「文化馆东厅，楼层待核」，再找清晰图。还查不到，可以把「请问 16 日分享会在几楼？」拟好，等我决定要不要问。

## 回给谁，怎么算办完

假设组织者引用的正是这张通知，通知上还写着「请私信组织者报名」。这时我应该拿到这样一条答复。

> 5 月 16 日下午 2 点，文化馆三楼东厅。楼层是组织者回复这张图时确认的。最晚 5 月 14 日下午 6 点私信报名。草稿是「你好，5 月 16 日的分享会我参加，报一位，谢谢！」还没发。

我说「用我的主号，把这句私发给发通知的组织者」，AI 才核对账号和收件人，发完再从私聊里把这句话找出来核实。如果发通知的群友只是代转，就先弄清组织者是谁。

最麻烦的是发到一半断了。用 WeChatDirect [按条发送](https://wly0829.cn/wechat-direct/实时接话.html)时，如果没拿到明确回执，它会停下。接着办时，先回到那个私聊，按发送时间、发言人和原话查这一条。查到了就不补发，查不清就告诉我「发送结果待核」。只有确认没发出去，才按原来的授权继续。

**「我发了报名消息」和「组织者给我留了座」要分开报。** 我让 AI [代办事务](https://wly0829.cn/principles/#section-05)时，如果问的是「我有座位了吗」，它还得看组织者怎么回。

---

## What is a personal agent? A scanned notice in a WeChat group

By [吴乐阳](https://wly0829.cn/) ([wlyaaaaa](https://github.com/wlyaaaaa)) · [读中文版](#personal-agent-是什么从一张微信里的扫描件说起)

I use the term [personal agent](https://wly0829.cn/principles/) for an AI that acts on my instructions, uses my tools and checks the outcome for me. It can work out when a talk starts and which floor to go to. I decide whether to attend and whether it can sign me up.

Suppose someone posts a scanned notice in my book club’s WeChat group. Here’s a request you can try with an agent that has access to the chat.

> Find the notice in the book club group today. When and where is the talk? When do I need to reply? Draft an RSVP and leave it unsent.

### Two dates and a faint stroke

On my computer, [WeChatDirect](https://wly0829.cn/wechat-direct/project.html) can find messages by group and time, retrieve attachments, identify speakers and show which message a reply quotes. The agent opens the image attached to the announcement and looks for corrections from the organizer.

[LocalOCR](https://wly0829.cn/localocr/project.html) reads the fine print locally. It checks each page and can send a difficult page to a second model for another pass. The agent also [reads the image independently](https://wly0829.cn/localocr/localocr.html) and flags any differences. Here are two details worth checking in this example.

| What the agent sees | How to check it |
| --- | --- |
| May 14 at 6 p.m. and May 16 at 2 p.m. | Read the label beside each date. The first says 报名截止 (registration closes). The second says 分享会开始 (the talk begins). |
| East Hall, Cultural Center, floor 二 or 三? | A faint middle stroke turns 二 (two) into 三 (three). The organizer wrote “third floor” in the group. Follow the quoted message to see which event they meant. |

If that reply was about a different event, the agent can still tell me “East Hall, Cultural Center, floor unconfirmed” and look for a clearer copy. If the floor is still unclear, it can draft “Which floor is the talk on May 16?” and wait for my go-ahead.

### Who gets the reply, and when is the job done?

Suppose the organizer did quote this notice, and the notice asks people to register by private message. Here’s what I’d expect back.

> May 16 at 2 p.m., East Hall, third floor of the Cultural Center. The organizer confirmed the floor in a reply to the scan. Send a private message by May 14 at 6 p.m. My draft is “Hi, I’d like to reserve one place for the May 16 talk. Thanks!” I haven’t sent it.

If I say “Use my main account and send that privately to the organizer who posted the notice,” the agent checks the account and recipient before sending, then finds the outgoing message in the private chat to verify it. If someone else forwarded the scan, it needs to establish who the organizer is first.

What if the connection drops mid-send? WeChatDirect’s [message-by-message sending mode](https://wly0829.cn/wechat-direct/实时接话.html) stops if the result is unclear. To resume, the agent checks the private chat for the outgoing message, matching the time, sender and text. A match rules out a retry. If the result is still unclear, the agent tells me so. It can retry under my original instructions once it confirms the message never went out.

**“I sent your RSVP” and “You have a seat” are two different claims.** If I asked whether I have a place, the agent still needs to check the organizer’s reply. That distinction shapes [how I delegate tasks](https://wly0829.cn/principles/#section-05).

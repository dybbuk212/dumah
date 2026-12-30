-- Production defaults only: one settings row and starter templates.
INSERT OR IGNORE INTO workspace_settings (id, workspace_name, from_name, from_email, reply_to, domain, public_key)
VALUES (1, 'DUMAH', 'Dumah', '', '', '', 'pk_' || lower(hex(randomblob(24))));

INSERT OR IGNORE INTO templates (id, name, category, subject, content, accent, updated_at) VALUES
(1, 'The quiet launch', 'Product', 'Something new has arrived', 'Meet the latest addition to Dumah. Considered details, honest materials, and made to last.

Discover what’s new →', 'sage', datetime('now','-2 days')),
(2, 'A letter from us', 'Newsletter', 'A few things on our minds', 'Hello friend,

We’ve been thinking about what makes a message feel human. Here are a few of our favorite examples.

Read the letter →', 'sand', datetime('now','-4 days')),
(3, 'You’re invited', 'Event', 'Save your seat', 'Join us for an evening of good conversation and new perspectives.

Thursday, 6:00 PM
Reserve your place →', 'lavender', datetime('now','-6 days')),
(4, 'A little welcome', 'Onboarding', 'We’re so glad you’re here', 'Welcome to the community. Here’s a small guide to help you feel at home.

Let’s get started →', 'sky', datetime('now','-8 days')),
(5, 'The weekly edit', 'Newsletter', 'This week, beautifully considered', 'Five stories, three objects, and one idea worth taking with you into the weekend.

Explore the edit →', 'rose', datetime('now','-10 days')),
(6, 'An offer, with warmth', 'Promotion', 'A treat from us to you', 'As a thank you for being here, enjoy 15% off your next order.

Use code DUMAH15', 'gold', datetime('now','-12 days'));

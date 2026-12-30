INSERT OR IGNORE INTO workspace_settings (id, workspace_name, from_name, from_email, reply_to, timezone, domain, plan, monthly_limit, public_key, email_tracking, customer_language)
VALUES (1, 'DUMAH', 'Dumah', 'hello@dumah.email', 'alex@dumah.email', 'America/New_York', 'dumah.email', 'Scale', 250000, 'pk_demo_dumah_public_key_8f3a1c9e2b7d4f6a0c5e', 'enabled', 'English (US)');

INSERT OR IGNORE INTO campaigns (id, name, subject, status, audience, recipients, delivered, opens, clicks, content, sent_at, created_at, updated_at) VALUES
(1, 'The Quiet Dispatch #38', 'The things worth keeping', 'sent', 'All subscribers', 14820, 14591, 7012, 1304, 'This week, a few things worth slowing down for: one essay, one object, one question to carry with you.

Read The Quiet Dispatch →', datetime('now','-2 hours'), datetime('now','-8 days'), datetime('now','-2 hours')),
(2, 'Product notes: June', 'Small improvements, thoughtfully made', 'sent', 'Customers', 8932, 8760, 4112, 638, 'This month we made Dumah faster, calmer, and a little more delightful.

See what’s new →', datetime('now','-3 days'), datetime('now','-7 days'), datetime('now','-3 days')),
(3, 'A warm welcome', 'You’re in. Here’s what to expect.', 'active', 'New subscribers', 6240, 6188, 3862, 728, 'Welcome. We’re glad you’re here.

Expect thoughtful stories, useful ideas, and the occasional lovely thing — never noise.', datetime('now','-12 days'), datetime('now','-15 days'), datetime('now','-1 day')),
(4, 'Field notes: silence', 'On saying less and meaning more', 'sent', 'Engaged readers', 9871, 9701, 5233, 891, 'What if the loudest thing an inbox ever received was a considered sentence?

Read the essay →', datetime('now','-6 days'), datetime('now','-9 days'), datetime('now','-6 days')),
(5, 'Your early access invitation', 'A first look, just for you', 'scheduled', 'VIP list', 1840, 0, 0, 0, 'You’re invited to experience what we’ve been working on. Early access begins tomorrow.', datetime('now','+2 days'), datetime('now','-2 days'), datetime('now','-5 hours')),
(6, 'June field notes', 'What we’re learning this month', 'draft', 'All subscribers', 24892, 0, 0, 0, 'A few observations from a month of building, reading, and paying attention.', NULL, datetime('now','-1 day'), datetime('now','-1 hour'));

INSERT OR IGNORE INTO contacts (id, email, first_name, last_name, status, segment, created_at, last_active_at) VALUES
(1, 'olivia.martin@example.com', 'Olivia', 'Martin', 'subscribed', 'VIP', datetime('now','-20 days'), datetime('now','-1 hour')),
(2, 'noah.williams@example.com', 'Noah', 'Williams', 'subscribed', 'Newsletter', datetime('now','-18 days'), datetime('now','-3 hours')),
(3, 'emma.chen@example.com', 'Emma', 'Chen', 'subscribed', 'Customers', datetime('now','-16 days'), datetime('now','-6 hours')),
(4, 'liam.brown@example.com', 'Liam', 'Brown', 'subscribed', 'Newsletter', datetime('now','-14 days'), datetime('now','-8 hours')),
(5, 'sophia.garcia@example.com', 'Sophia', 'Garcia', 'subscribed', 'Engaged', datetime('now','-12 days'), datetime('now','-1 day')),
(6, 'ethan.davis@example.com', 'Ethan', 'Davis', 'pending', 'Newsletter', datetime('now','-10 days'), datetime('now','-1 day')),
(7, 'ava.wilson@example.com', 'Ava', 'Wilson', 'subscribed', 'VIP', datetime('now','-9 days'), datetime('now','-2 days')),
(8, 'lucas.moore@example.com', 'Lucas', 'Moore', 'subscribed', 'Customers', datetime('now','-8 days'), datetime('now','-2 days')),
(9, 'isabella.taylor@example.com', 'Isabella', 'Taylor', 'unsubscribed', 'Newsletter', datetime('now','-7 days'), datetime('now','-5 days')),
(10, 'mason.anderson@example.com', 'Mason', 'Anderson', 'subscribed', 'Engaged', datetime('now','-6 days'), datetime('now','-6 days'));

INSERT OR IGNORE INTO segments (id, name, description, type, rules, created_at) VALUES
(1, 'Engaged readers', 'Subscribers who open and click regularly.', 'rules', '[{"field":"segment","operator":"is","value":"Engaged"}]', datetime('now','-20 days')),
(2, 'Customers', 'Everyone who has purchased at least once.', 'rules', '[{"field":"segment","operator":"is","value":"Customers"}]', datetime('now','-34 days')),
(3, 'VIP list', 'Hand-picked contacts for early access.', 'manual', '[{"field":"segment","operator":"is","value":"VIP"}]', datetime('now','-48 days'));

INSERT OR IGNORE INTO api_keys (id, name, key, access, scope, created_at) VALUES
(1, 'Default', 'sk_demo_dumah_default_key_3f8a1c7e9b2d4f6a0c5b', 'Full access', 'Any domain', datetime('now','-90 days'));

INSERT OR IGNORE INTO team_members (id, name, email, role, status, created_at) VALUES
(1, 'Alex Morgan', 'alex@dumah.email', 'Owner', 'active', datetime('now','-120 days')),
(2, 'Jordan Lee', 'jordan@dumah.email', 'Admin', 'active', datetime('now','-60 days')),
(3, 'Sam Rivera', 'sam@dumah.email', 'Member', 'invited', datetime('now','-3 days'));

INSERT OR IGNORE INTO domains (id, domain, status, created_at) VALUES (1, 'dumah.email', 'verified', datetime('now','-30 days'));

INSERT OR IGNORE INTO workflows (id, name, description, trigger, status, steps, entered, completed, updated_at) VALUES
(1, 'Welcome journey', 'A thoughtful first hello for every new subscriber.', 'event.user.signed_up', 'active', 4, 1248, 1102, datetime('now','-2 hours')),
(2, 'Win back the quiet ones', 'Reconnect with subscribers who haven’t opened in 60 days.', 'event.user.inactive_60_days', 'active', 3, 386, 214, datetime('now','-1 day')),
(3, 'Post-purchase care', 'Help customers get the most from their recent order.', 'event.user.order.completed', 'paused', 5, 942, 861, datetime('now','-3 days')),
(4, 'Birthday note', 'Send a personal note and a little something special.', 'event.user.birthday', 'draft', 2, 0, 0, datetime('now','-5 days'));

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

INSERT OR IGNORE INTO activities (id, type, title, detail, created_at) VALUES
(1, 'campaign', 'The Quiet Dispatch #38 was sent', '14,591 emails delivered', datetime('now','-2 hours')),
(2, 'contact', '24 new subscribers joined', 'Mostly from your homepage form', datetime('now','-4 hours')),
(3, 'workflow', 'Welcome journey completed', '38 contacts finished the workflow', datetime('now','-7 hours')),
(4, 'domain', 'dumah.email is verified', 'DKIM and SPF are looking healthy', datetime('now','-1 day')),
(5, 'campaign', 'Product notes: June was sent', '46.2% open rate', datetime('now','-3 days')),
(6, 'contact', 'Segment updated', 'VIP list now has 1,840 contacts', datetime('now','-4 days'));

INSERT OR IGNORE INTO daily_metrics (day, delivered, opens, clicks, contacts, unsubscribes) VALUES
(date('now','-13 days'), 3250, 1412, 228, 46, 3),
(date('now','-12 days'), 3680, 1650, 274, 62, 2),
(date('now','-11 days'), 3420, 1538, 240, 51, 4),
(date('now','-10 days'), 4100, 1904, 318, 74, 2),
(date('now','-9 days'), 4520, 2168, 348, 68, 3),
(date('now','-8 days'), 3980, 1780, 282, 59, 2),
(date('now','-7 days'), 4860, 2310, 402, 83, 3),
(date('now','-6 days'), 5240, 2536, 438, 76, 2),
(date('now','-5 days'), 4720, 2184, 366, 62, 4),
(date('now','-4 days'), 5580, 2742, 492, 91, 2),
(date('now','-3 days'), 6120, 3018, 534, 84, 3),
(date('now','-2 days'), 5840, 2826, 478, 73, 2),
(date('now','-1 days'), 6680, 3294, 586, 102, 3),
(date('now'), 7120, 3542, 642, 96, 2);

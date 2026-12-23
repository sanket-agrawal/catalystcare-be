-- Idempotent seed/backfill for curated categories and all 43 subcategory slugs.
-- Safe to run on production: never overwrites existing names/descriptions/UUIDs and avoids duplicates.
DO $$
DECLARE
  v_cat_id TEXT;
  v_sub_id TEXT;
BEGIN

  -- Category: anxiety-stress
  v_cat_id := NULL;
  SELECT id INTO v_cat_id FROM "categories" WHERE slug IN ('anxiety-stress', 'anxiety', 'anxiety-disorders', 'stress', 'anxiety-and-stress') ORDER BY CASE WHEN slug = 'anxiety-stress' THEN 0 ELSE 1 END LIMIT 1;
  IF v_cat_id IS NULL THEN
    SELECT id INTO v_cat_id FROM "categories" WHERE LOWER(name) = LOWER('Anxiety & Stress') LIMIT 1;
    IF v_cat_id IS NOT NULL THEN
      UPDATE "categories" SET slug = 'anxiety-stress', updated_at = NOW() WHERE id = v_cat_id AND slug IS NULL;
    END IF;
  END IF;
  IF v_cat_id IS NULL THEN
    INSERT INTO "categories" ("id", "name", "description", "slug", "tagline", "websiteDesc", "created_at", "updated_at")
    VALUES (gen_random_uuid()::text, 'Anxiety & Stress', 'When your mind won''t slow down — constant worry, panic, overthinking, pressure — talking to the right psychologist helps. Private video sessions from ₹499.', 'anxiety-stress', 'Private video sessions from ₹499', 'When your mind won''t slow down — constant worry, panic, overthinking, pressure — talking to the right psychologist helps. Private video sessions from ₹499.', NOW(), NOW())
    ON CONFLICT DO NOTHING;
    SELECT id INTO v_cat_id FROM "categories" WHERE slug = 'anxiety-stress' OR LOWER(name) = LOWER('Anxiety & Stress') LIMIT 1;
  END IF;

  -- SubCategory: generalized-anxiety
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'generalized-anxiety' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Generalized Anxiety') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'generalized-anxiety', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Generalized Anxiety', 'Persistent, uncontrollable worry and physical tension about everyday matters that makes it hard to unwind or focus.', v_cat_id, 'generalized-anxiety', 'Persistent, uncontrollable worry and physical tension about everyday matters that makes it hard to unwind or focus.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: social-anxiety
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'social-anxiety' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Social Anxiety') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'social-anxiety', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Social Anxiety', 'Intense fear of scrutiny, judgment, or embarrassment in social, professional, or group settings.', v_cat_id, 'social-anxiety', 'Intense fear of scrutiny, judgment, or embarrassment in social, professional, or group settings.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: panic
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'panic' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Panic Disorders') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'panic', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Panic Disorders', 'Sudden episodes of intense fear, rapid heartbeat, shortness of breath, and physical dread with no clear trigger.', v_cat_id, 'panic', 'Sudden episodes of intense fear, rapid heartbeat, shortness of breath, and physical dread with no clear trigger.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: stress-management
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'stress-management' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Stress Management') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'stress-management', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Stress Management', 'Practical coping tools for demanding workplaces, academic pressure, and lifestyle overload before it damages your health.', v_cat_id, 'stress-management', 'Practical coping tools for demanding workplaces, academic pressure, and lifestyle overload before it damages your health.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: burnout
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'burnout' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Burnout') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'burnout', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Burnout', 'Deep physical, mental, and emotional exhaustion caused by prolonged, unmanaged pressure and chronic overload.', v_cat_id, 'burnout', 'Deep physical, mental, and emotional exhaustion caused by prolonged, unmanaged pressure and chronic overload.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- Category: mood-disorders
  v_cat_id := NULL;
  SELECT id INTO v_cat_id FROM "categories" WHERE slug IN ('mood-disorders', 'depression', 'mood', 'depression-mood-disorders') ORDER BY CASE WHEN slug = 'mood-disorders' THEN 0 ELSE 1 END LIMIT 1;
  IF v_cat_id IS NULL THEN
    SELECT id INTO v_cat_id FROM "categories" WHERE LOWER(name) = LOWER('Mood Disorders') LIMIT 1;
    IF v_cat_id IS NOT NULL THEN
      UPDATE "categories" SET slug = 'mood-disorders', updated_at = NOW() WHERE id = v_cat_id AND slug IS NULL;
    END IF;
  END IF;
  IF v_cat_id IS NULL THEN
    INSERT INTO "categories" ("id", "name", "description", "slug", "tagline", "websiteDesc", "created_at", "updated_at")
    VALUES (gen_random_uuid()::text, 'Mood Disorders', 'Persistent sadness, numbness, or exhaustion isn''t something you have to push through alone. Confidential online sessions from ₹499.', 'mood-disorders', 'Confidential online sessions from ₹499', 'Persistent sadness, numbness, or exhaustion isn''t something you have to push through alone. Confidential online sessions from ₹499.', NOW(), NOW())
    ON CONFLICT DO NOTHING;
    SELECT id INTO v_cat_id FROM "categories" WHERE slug = 'mood-disorders' OR LOWER(name) = LOWER('Mood Disorders') LIMIT 1;
  END IF;

  -- SubCategory: depression
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'depression' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Depression & Low Mood') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'depression', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Depression & Low Mood', 'A persistent heaviness, loss of interest, and lack of energy that rest and sleep don''t seem to cure.', v_cat_id, 'depression', 'A persistent heaviness, loss of interest, and lack of energy that rest and sleep don''t seem to cure.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: postpartum-depression
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'postpartum-depression' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Postpartum Depression') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'postpartum-depression', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Postpartum Depression', 'Overwhelming sadness, anxiety, and fatigue following childbirth, treated with gentle, evidence-based psychological support.', v_cat_id, 'postpartum-depression', 'Overwhelming sadness, anxiety, and fatigue following childbirth, treated with gentle, evidence-based psychological support.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: academic-stress-depression
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'academic-stress-depression' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Depression During Academic Prep') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'academic-stress-depression', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Depression During Academic Prep', 'Despair, isolation, and self-worth loss linked to intense competitive exams, career milestones, or educational pressure.', v_cat_id, 'academic-stress-depression', 'Despair, isolation, and self-worth loss linked to intense competitive exams, career milestones, or educational pressure.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: mid-life-emptiness
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'mid-life-emptiness' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Mid-life Emptiness') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'mid-life-emptiness', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Mid-life Emptiness', 'Navigating feelings of numbness, unfulfilled purpose, or existential disconnect during life transitions.', v_cat_id, 'mid-life-emptiness', 'Navigating feelings of numbness, unfulfilled purpose, or existential disconnect during life transitions.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: bipolar-mood-swings
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'bipolar-mood-swings' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Bipolar & Mood Cycles') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'bipolar-mood-swings', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Bipolar & Mood Cycles', 'Managing significant fluctuations in mood, energy, and functioning with structured psychological tools.', v_cat_id, 'bipolar-mood-swings', 'Managing significant fluctuations in mood, energy, and functioning with structured psychological tools.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- Category: couples-therapy-marriage-counselling-online
  v_cat_id := NULL;
  SELECT id INTO v_cat_id FROM "categories" WHERE slug IN ('couples-therapy-marriage-counselling-online', 'relations-personal', 'relationships', 'relationship-issues', 'personality-relationship-issues', 'couples-therapy') ORDER BY CASE WHEN slug = 'couples-therapy-marriage-counselling-online' THEN 0 ELSE 1 END LIMIT 1;
  IF v_cat_id IS NULL THEN
    SELECT id INTO v_cat_id FROM "categories" WHERE LOWER(name) = LOWER('Relationships & Personal') LIMIT 1;
    IF v_cat_id IS NOT NULL THEN
      UPDATE "categories" SET slug = 'couples-therapy-marriage-counselling-online', updated_at = NOW() WHERE id = v_cat_id AND slug IS NULL;
    END IF;
  END IF;
  IF v_cat_id IS NULL THEN
    INSERT INTO "categories" ("id", "name", "description", "slug", "tagline", "websiteDesc", "created_at", "updated_at")
    VALUES (gen_random_uuid()::text, 'Relationships & Personal', 'Whether you''re fighting too often, drifting apart, or preparing for marriage — a trained couples therapist helps you hear each other again. Join from the same room or different cities. From ₹499 per session.', 'couples-therapy-marriage-counselling-online', 'Join from the same room or different cities. From ₹499 per session.', 'Whether you''re fighting too often, drifting apart, or preparing for marriage — a trained couples therapist helps you hear each other again. Join from the same room or different cities. From ₹499 per session.', NOW(), NOW())
    ON CONFLICT DO NOTHING;
    SELECT id INTO v_cat_id FROM "categories" WHERE slug = 'couples-therapy-marriage-counselling-online' OR LOWER(name) = LOWER('Relationships & Personal') LIMIT 1;
  END IF;

  -- SubCategory: recurring-conflicts
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'recurring-conflicts' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Communication & Conflict Resolution') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'recurring-conflicts', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Communication & Conflict Resolution', 'Breaking recurring blame loops and learning constructive ways to express needs without triggering defense mechanisms.', v_cat_id, 'recurring-conflicts', 'Breaking recurring blame loops and learning constructive ways to express needs without triggering defense mechanisms.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: emotional-distance
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'emotional-distance' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Emotional Intimacy & Connection') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'emotional-distance', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Emotional Intimacy & Connection', 'Restoring warmth and emotional safety when you feel like flatmates living separate lives under the same roof.', v_cat_id, 'emotional-distance', 'Restoring warmth and emotional safety when you feel like flatmates living separate lives under the same roof.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: infidelity-trust
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'infidelity-trust' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Infidelity & Rebuilding Trust') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'infidelity-trust', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Infidelity & Rebuilding Trust', 'Structured, professional guidance to address emotional or physical betrayal and explore whether and how trust can be restored.', v_cat_id, 'infidelity-trust', 'Structured, professional guidance to address emotional or physical betrayal and explore whether and how trust can be restored.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: premarital-counselling
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'premarital-counselling' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Premarital Counselling') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'premarital-counselling', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Premarital Counselling', 'Aligning expectations on family, finances, communication, and values before marriage to build a resilient foundation.', v_cat_id, 'premarital-counselling', 'Aligning expectations on family, finances, communication, and values before marriage to build a resilient foundation.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: family-in-law-pressure
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'family-in-law-pressure' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Family & In-Law Dynamics') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'family-in-law-pressure', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Family & In-Law Dynamics', 'Setting healthy relationship boundaries while respecting cultural and family expectations without damaging your bond.', v_cat_id, 'family-in-law-pressure', 'Setting healthy relationship boundaries while respecting cultural and family expectations without damaging your bond.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: toxic-relationship-recovery
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'toxic-relationship-recovery' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Toxic Relationship & Separation Support') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'toxic-relationship-recovery', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Toxic Relationship & Separation Support', 'Clarity, self-worth rebuilding, and emotional grounding for individuals navigating or ending emotionally destructive relationships.', v_cat_id, 'toxic-relationship-recovery', 'Clarity, self-worth rebuilding, and emotional grounding for individuals navigating or ending emotionally destructive relationships.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- Category: self-identity
  v_cat_id := NULL;
  SELECT id INTO v_cat_id FROM "categories" WHERE slug IN ('self-identity', 'self-esteem', 'identity', 'self-worth') ORDER BY CASE WHEN slug = 'self-identity' THEN 0 ELSE 1 END LIMIT 1;
  IF v_cat_id IS NULL THEN
    SELECT id INTO v_cat_id FROM "categories" WHERE LOWER(name) = LOWER('Self-Identity & Self-Worth') LIMIT 1;
    IF v_cat_id IS NOT NULL THEN
      UPDATE "categories" SET slug = 'self-identity', updated_at = NOW() WHERE id = v_cat_id AND slug IS NULL;
    END IF;
  END IF;
  IF v_cat_id IS NULL THEN
    INSERT INTO "categories" ("id", "name", "description", "slug", "tagline", "websiteDesc", "created_at", "updated_at")
    VALUES (gen_random_uuid()::text, 'Self-Identity & Self-Worth', 'Feeling not good enough, unsure who you are, or stuck about where life is going? A verified psychologist helps you understand yourself and build steadier self-worth. Private video sessions from ₹499.', 'self-identity', 'Private video sessions from ₹499', 'Feeling not good enough, unsure who you are, or stuck about where life is going? A verified psychologist helps you understand yourself and build steadier self-worth. Private video sessions from ₹499.', NOW(), NOW())
    ON CONFLICT DO NOTHING;
    SELECT id INTO v_cat_id FROM "categories" WHERE slug = 'self-identity' OR LOWER(name) = LOWER('Self-Identity & Self-Worth') LIMIT 1;
  END IF;

  -- SubCategory: self-worth
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'self-worth' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Self-Worth & Value') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'self-worth', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Self-Worth & Value', 'Building a steady sense of inner value that doesn''t collapse with outside opinions, mistakes, or setbacks.', v_cat_id, 'self-worth', 'Building a steady sense of inner value that doesn''t collapse with outside opinions, mistakes, or setbacks.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: life-purpose
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'life-purpose' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Life Purpose & Direction') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'life-purpose', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Life Purpose & Direction', 'Gaining clarity on what truly matters to you when life feels aimless, overwhelming, or misaligned.', v_cat_id, 'life-purpose', 'Gaining clarity on what truly matters to you when life feels aimless, overwhelming, or misaligned.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: identity-exploration
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'identity-exploration' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Identity Exploration') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'identity-exploration', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Identity Exploration', 'A safe, affirming space to explore who you are — including questions about sexuality, gender, culture or faith.', v_cat_id, 'identity-exploration', 'A safe, affirming space to explore who you are — including questions about sexuality, gender, culture or faith.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: low-self-esteem
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'low-self-esteem' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Low Self-Esteem') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'low-self-esteem', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Low Self-Esteem', 'Untangling persistent feelings of inadequacy, self-doubt, and the habit of putting yourself last.', v_cat_id, 'low-self-esteem', 'Untangling persistent feelings of inadequacy, self-doubt, and the habit of putting yourself last.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- Category: lifestyle-habits
  v_cat_id := NULL;
  SELECT id INTO v_cat_id FROM "categories" WHERE slug IN ('lifestyle-habits', 'habits', 'sleep', 'lifestyle', 'digital-fatigue') ORDER BY CASE WHEN slug = 'lifestyle-habits' THEN 0 ELSE 1 END LIMIT 1;
  IF v_cat_id IS NULL THEN
    SELECT id INTO v_cat_id FROM "categories" WHERE LOWER(name) = LOWER('Lifestyle & Daily Habits') LIMIT 1;
    IF v_cat_id IS NOT NULL THEN
      UPDATE "categories" SET slug = 'lifestyle-habits', updated_at = NOW() WHERE id = v_cat_id AND slug IS NULL;
    END IF;
  END IF;
  IF v_cat_id IS NULL THEN
    INSERT INTO "categories" ("id", "name", "description", "slug", "tagline", "websiteDesc", "created_at", "updated_at")
    VALUES (gen_random_uuid()::text, 'Lifestyle & Daily Habits', 'When sleep, screens, food or substances start running your day, a psychologist helps you understand why and change it in small, realistic steps. Private online sessions from ₹499.', 'lifestyle-habits', 'Private online sessions from ₹499', 'When sleep, screens, food or substances start running your day, a psychologist helps you understand why and change it in small, realistic steps. Private online sessions from ₹499.', NOW(), NOW())
    ON CONFLICT DO NOTHING;
    SELECT id INTO v_cat_id FROM "categories" WHERE slug = 'lifestyle-habits' OR LOWER(name) = LOWER('Lifestyle & Daily Habits') LIMIT 1;
  END IF;

  -- SubCategory: digital-fatigue
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'digital-fatigue' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Digital Fatigue & Screen Habits') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'digital-fatigue', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Digital Fatigue & Screen Habits', 'Reclaiming focus and evening peace when doomscrolling, gaming, or screen compulsions take over your hours.', v_cat_id, 'digital-fatigue', 'Reclaiming focus and evening peace when doomscrolling, gaming, or screen compulsions take over your hours.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: sleep
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'sleep' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Sleep & Insomnia') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'sleep', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Sleep & Insomnia', 'Resetting racing thoughts and sleep patterns so you can fall asleep naturally and wake up rested.', v_cat_id, 'sleep', 'Resetting racing thoughts and sleep patterns so you can fall asleep naturally and wake up rested.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: eating-concerns
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'eating-concerns' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Eating Concerns & Body Image') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'eating-concerns', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Eating Concerns & Body Image', 'Exploring the emotional drivers behind stress eating, restrictive patterns, or body image distress in a supportive setting.', v_cat_id, 'eating-concerns', 'Exploring the emotional drivers behind stress eating, restrictive patterns, or body image distress in a supportive setting.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: substance-use
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'substance-use' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Substance & Habit Support') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'substance-use', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Substance & Habit Support', 'Confidential psychological support to understand cravings, dependency triggers, and build healthier daily coping tools.', v_cat_id, 'substance-use', 'Confidential psychological support to understand cravings, dependency triggers, and build healthier daily coping tools.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: anger
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'anger' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Anger & Emotional Regulation') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'anger', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Anger & Emotional Regulation', 'Understanding what triggers sudden anger or irritability and learning de-escalation techniques that stick.', v_cat_id, 'anger', 'Understanding what triggers sudden anger or irritability and learning de-escalation techniques that stick.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: adult-adhd
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'adult-adhd' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Adult ADHD & Focus Habits') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'adult-adhd', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Adult ADHD & Focus Habits', 'Practical psychological strategies for executive dysfunction, chronic procrastination, and maintaining daily momentum.', v_cat_id, 'adult-adhd', 'Practical psychological strategies for executive dysfunction, chronic procrastination, and maintaining daily momentum.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- Category: trauma-grief
  v_cat_id := NULL;
  SELECT id INTO v_cat_id FROM "categories" WHERE slug IN ('trauma-grief', 'trauma', 'grief', 'ptsd', 'loss', 'trauma-and-grief') ORDER BY CASE WHEN slug = 'trauma-grief' THEN 0 ELSE 1 END LIMIT 1;
  IF v_cat_id IS NULL THEN
    SELECT id INTO v_cat_id FROM "categories" WHERE LOWER(name) = LOWER('Trauma & Grief') LIMIT 1;
    IF v_cat_id IS NOT NULL THEN
      UPDATE "categories" SET slug = 'trauma-grief', updated_at = NOW() WHERE id = v_cat_id AND slug IS NULL;
    END IF;
  END IF;
  IF v_cat_id IS NULL THEN
    INSERT INTO "categories" ("id", "name", "description", "slug", "tagline", "websiteDesc", "created_at", "updated_at")
    VALUES (gen_random_uuid()::text, 'Trauma & Grief', 'For loss, painful memories, or experiences that still feel heavy. A trauma-informed psychologist helps you process safely, without pressure to relive everything. Private sessions from ₹499.', 'trauma-grief', 'Private sessions from ₹499', 'For loss, painful memories, or experiences that still feel heavy. A trauma-informed psychologist helps you process safely, without pressure to relive everything. Private sessions from ₹499.', NOW(), NOW())
    ON CONFLICT DO NOTHING;
    SELECT id INTO v_cat_id FROM "categories" WHERE slug = 'trauma-grief' OR LOWER(name) = LOWER('Trauma & Grief') LIMIT 1;
  END IF;

  -- SubCategory: grief-loss
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'grief-loss' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Grief & Bereavement') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'grief-loss', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Grief & Bereavement', 'Compassionate support through the disorientation, sadness, and life adjustments after losing someone close.', v_cat_id, 'grief-loss', 'Compassionate support through the disorientation, sadness, and life adjustments after losing someone close.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: ptsd
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'ptsd' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('PTSD & Traumatic Stress') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'ptsd', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'PTSD & Traumatic Stress', 'Evidence-based support for flashbacks, hypervigilance, and nervous system overwhelm following traumatic events.', v_cat_id, 'ptsd', 'Evidence-based support for flashbacks, hypervigilance, and nervous system overwhelm following traumatic events.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: childhood-trauma
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'childhood-trauma' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Childhood Trauma & Neglect') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'childhood-trauma', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Childhood Trauma & Neglect', 'Safely exploring early emotional wounds, boundary ruptures, and their lasting echoes in adult relationships.', v_cat_id, 'childhood-trauma', 'Safely exploring early emotional wounds, boundary ruptures, and their lasting echoes in adult relationships.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: abuse-recovery
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'abuse-recovery' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Abuse Recovery & Safety') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'abuse-recovery', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Abuse Recovery & Safety', 'Gentle, non-judgmental healing from physical, emotional, or psychological abuse with grounded, trauma-informed psychological care.', v_cat_id, 'abuse-recovery', 'Gentle, non-judgmental healing from physical, emotional, or psychological abuse with grounded, trauma-informed psychological care.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- Category: thought-concerns
  v_cat_id := NULL;
  SELECT id INTO v_cat_id FROM "categories" WHERE slug IN ('thought-concerns', 'overthinking', 'ocd', 'intrusive-thoughts', 'perfectionism') ORDER BY CASE WHEN slug = 'thought-concerns' THEN 0 ELSE 1 END LIMIT 1;
  IF v_cat_id IS NULL THEN
    SELECT id INTO v_cat_id FROM "categories" WHERE LOWER(name) = LOWER('Thought Concerns & OCD') LIMIT 1;
    IF v_cat_id IS NOT NULL THEN
      UPDATE "categories" SET slug = 'thought-concerns', updated_at = NOW() WHERE id = v_cat_id AND slug IS NULL;
    END IF;
  END IF;
  IF v_cat_id IS NULL THEN
    INSERT INTO "categories" ("id", "name", "description", "slug", "tagline", "websiteDesc", "created_at", "updated_at")
    VALUES (gen_random_uuid()::text, 'Thought Concerns & OCD', 'When your thoughts feel loud, repetitive or impossible to switch off, a psychologist trained in CBT helps you loosen their grip. Private online sessions from ₹499.', 'thought-concerns', 'Private online sessions from ₹499', 'When your thoughts feel loud, repetitive or impossible to switch off, a psychologist trained in CBT helps you loosen their grip. Private online sessions from ₹499.', NOW(), NOW())
    ON CONFLICT DO NOTHING;
    SELECT id INTO v_cat_id FROM "categories" WHERE slug = 'thought-concerns' OR LOWER(name) = LOWER('Thought Concerns & OCD') LIMIT 1;
  END IF;

  -- SubCategory: overthinking
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'overthinking' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Chronic Overthinking & Mental Loops') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'overthinking', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Chronic Overthinking & Mental Loops', 'Breaking out of constant analysis paralysis, rumination, and worst-case scenario replays.', v_cat_id, 'overthinking', 'Breaking out of constant analysis paralysis, rumination, and worst-case scenario replays.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: negative-self-talk
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'negative-self-talk' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Negative Self-Talk & Inner Critic') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'negative-self-talk', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Negative Self-Talk & Inner Critic', 'Learning to soften an internal monologue that criticizes, belittles, or questions your every move.', v_cat_id, 'negative-self-talk', 'Learning to soften an internal monologue that criticizes, belittles, or questions your every move.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: perfectionism
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'perfectionism' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Perfectionism & Fear of Failure') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'perfectionism', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Perfectionism & Fear of Failure', 'Loosening rigid standards, procrastination driven by fear of mistakes, and all-or-nothing thinking.', v_cat_id, 'perfectionism', 'Loosening rigid standards, procrastination driven by fear of mistakes, and all-or-nothing thinking.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: ocd-intrusive-thoughts
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'ocd-intrusive-thoughts' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('OCD & Intrusive Thoughts') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'ocd-intrusive-thoughts', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'OCD & Intrusive Thoughts', 'Specialized CBT and Exposure & Response Prevention (ERP) for distressing, recurring thoughts and checking rituals.', v_cat_id, 'ocd-intrusive-thoughts', 'Specialized CBT and Exposure & Response Prevention (ERP) for distressing, recurring thoughts and checking rituals.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- Category: catalyst-coach
  v_cat_id := NULL;
  SELECT id INTO v_cat_id FROM "categories" WHERE slug IN ('catalyst-coach', 'focus-motivation', 'focus-motivation-direction', 'focus', 'motivation') ORDER BY CASE WHEN slug = 'catalyst-coach' THEN 0 ELSE 1 END LIMIT 1;
  IF v_cat_id IS NULL THEN
    SELECT id INTO v_cat_id FROM "categories" WHERE LOWER(name) = LOWER('Focus, Motivation & Direction') LIMIT 1;
    IF v_cat_id IS NOT NULL THEN
      UPDATE "categories" SET slug = 'catalyst-coach', updated_at = NOW() WHERE id = v_cat_id AND slug IS NULL;
    END IF;
  END IF;
  IF v_cat_id IS NULL THEN
    INSERT INTO "categories" ("id", "name", "description", "slug", "tagline", "websiteDesc", "created_at", "updated_at")
    VALUES (gen_random_uuid()::text, 'Focus, Motivation & Direction', 'Stuck, unmotivated, or not following through on what matters? A verified psychologist helps you understand what''s getting in the way and build habits that last. Private online sessions from ₹499.', 'catalyst-coach', 'Private online sessions from ₹499', 'Stuck, unmotivated, or not following through on what matters? A verified psychologist helps you understand what''s getting in the way and build habits that last. Private online sessions from ₹499.', NOW(), NOW())
    ON CONFLICT DO NOTHING;
    SELECT id INTO v_cat_id FROM "categories" WHERE slug = 'catalyst-coach' OR LOWER(name) = LOWER('Focus, Motivation & Direction') LIMIT 1;
  END IF;

  -- SubCategory: goals-direction
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'goals-direction' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Goals & Life Direction') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'goals-direction', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Goals & Life Direction', 'Gaining alignment on your values, setting meaningful priorities, and creating a realistic path forward.', v_cat_id, 'goals-direction', 'Gaining alignment on your values, setting meaningful priorities, and creating a realistic path forward.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: focus-procrastination
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'focus-procrastination' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Focus & Procrastination') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'focus-procrastination', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Focus & Procrastination', 'Overcoming task avoidance, distraction loops, and the mental resistance between intending to work and doing it.', v_cat_id, 'focus-procrastination', 'Overcoming task avoidance, distraction loops, and the mental resistance between intending to work and doing it.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: habits-consistency
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'habits-consistency' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Habits & Consistency') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'habits-consistency', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Habits & Consistency', 'Designing small, sustainable behavioral changes that survive low-motivation days without relying on willpower alone.', v_cat_id, 'habits-consistency', 'Designing small, sustainable behavioral changes that survive low-motivation days without relying on willpower alone.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: resilience
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'resilience' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Stress & Resilience') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'resilience', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Stress & Resilience', 'Building emotional stamina to navigate setbacks, work overload, and uncertainty without burning out.', v_cat_id, 'resilience', 'Building emotional stamina to navigate setbacks, work overload, and uncertainty without burning out.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: life-transitions
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'life-transitions' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Life Transitions & Motivation') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'life-transitions', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Life Transitions & Motivation', 'Navigating career shifts, relocations, or new life stages with psychological clarity and steady support.', v_cat_id, 'life-transitions', 'Navigating career shifts, relocations, or new life stages with psychological clarity and steady support.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- Category: red-flag
  v_cat_id := NULL;
  SELECT id INTO v_cat_id FROM "categories" WHERE slug IN ('red-flag', 'safety', 'immediate-help') ORDER BY CASE WHEN slug = 'red-flag' THEN 0 ELSE 1 END LIMIT 1;
  IF v_cat_id IS NULL THEN
    SELECT id INTO v_cat_id FROM "categories" WHERE LOWER(name) = LOWER('Immediate Safety & Support') LIMIT 1;
    IF v_cat_id IS NOT NULL THEN
      UPDATE "categories" SET slug = 'red-flag', updated_at = NOW() WHERE id = v_cat_id AND slug IS NULL;
    END IF;
  END IF;
  IF v_cat_id IS NULL THEN
    INSERT INTO "categories" ("id", "name", "description", "slug", "tagline", "websiteDesc", "created_at", "updated_at")
    VALUES (gen_random_uuid()::text, 'Immediate Safety & Support', 'If you are having thoughts of harming yourself or need urgent support, please reach out. Support is available.', 'red-flag', 'Free, confidential psychological guidance', 'If you are having thoughts of harming yourself or need urgent support, please reach out. Support is available.', NOW(), NOW())
    ON CONFLICT DO NOTHING;
    SELECT id INTO v_cat_id FROM "categories" WHERE slug = 'red-flag' OR LOWER(name) = LOWER('Immediate Safety & Support') LIMIT 1;
  END IF;

  -- SubCategory: suicidal-ideation
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'suicidal-ideation' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Suicidal Ideation') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'suicidal-ideation', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Suicidal Ideation', 'Urgent psychological support and safety planning for thoughts of suicide.', v_cat_id, 'suicidal-ideation', 'Urgent psychological support and safety planning for thoughts of suicide.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: self-harm
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'self-harm' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Self-Harm') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'self-harm', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Self-Harm', 'Immediate compassionate support for urges or experiences of self-harm.', v_cat_id, 'self-harm', 'Immediate compassionate support for urges or experiences of self-harm.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: aggression-anger-issues
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'aggression-anger-issues' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Aggression & Anger Issues') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'aggression-anger-issues', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Aggression & Anger Issues', 'Safety-focused support for intense aggression or acute anger crises.', v_cat_id, 'aggression-anger-issues', 'Safety-focused support for intense aggression or acute anger crises.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;

  -- SubCategory: psychosis-hallucinations
  IF v_cat_id IS NOT NULL THEN
    v_sub_id := NULL;
    SELECT id INTO v_sub_id FROM "sub_categories" WHERE slug = 'psychosis-hallucinations' LIMIT 1;
    IF v_sub_id IS NULL THEN
      SELECT id INTO v_sub_id FROM "sub_categories" WHERE category_id = v_cat_id AND slug IS NULL AND LOWER(name) = LOWER('Psychosis & Hallucinations') LIMIT 1;
      IF v_sub_id IS NOT NULL THEN
        UPDATE "sub_categories" SET slug = 'psychosis-hallucinations', updated_at = NOW() WHERE id = v_sub_id;
      ELSE
        INSERT INTO "sub_categories" ("id", "name", "description", "category_id", "slug", "websiteDesc", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, 'Psychosis & Hallucinations', 'Urgent guidance and referral support for hallucinations or loss of reality testing.', v_cat_id, 'psychosis-hallucinations', 'Urgent guidance and referral support for hallucinations or loss of reality testing.', NOW(), NOW())
        ON CONFLICT ("slug") DO NOTHING;
      END IF;
    END IF;
  END IF;
END $$;

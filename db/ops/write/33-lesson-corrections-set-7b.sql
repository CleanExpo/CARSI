-- CARSI · 33 · CHANGES DATA · Lesson corrections, set 7b: 12 courses
-- WORDING: approved by the owner on 31/12/2026. Checked by AI only. No qualified person has reviewed it.
-- Merging changes no live lesson. A live run needs its own approval from the owner.
-- Run last, after files 18, 23, 27, 29 and 31. The live quiz rows and lessons have not been read.
-- Undo: run db/ops/write/34-revert-lesson-corrections-set-7b.sql.
-- Keep these courses closed in the course editor while this runs: a form opened before the run and saved
-- after it would put the other wording back.
-- Changes only lms_lessons.content_body (126 passages) and the question, options and explanation of 12
-- lms_quiz_questions rows, in 12 courses. No course hours, credits, enrolment, attempt or learner progress row is touched. The position of
-- each right answer stays. A learner part-way through one of these quizzes may need to restart it, so run this at
-- a quiet time.
-- Each lesson is found by its course and by the passage itself, which must appear exactly once in the whole course
-- and its replacement not at all. All-or-nothing: any other state stops the run and saves nothing.
DO $do$
DECLARE
  r record;
  found integer;
  has_old integer;
  has_new integer;
  target uuid;
  changed integer;
  done integer := 0;
  asked integer := 0;
BEGIN
  CREATE TEMP TABLE lesson_wording ON COMMIT DROP AS
    SELECT * FROM (VALUES
      ('S8-1', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$The assessor walks the loss with you and says, "The insurer wants this back in operation within five days, and the ambient in here is sitting at four degrees."$t$,
       $t$Once a licensed electrician has confirmed that the power is off, the assessor walks the loss with you and says, "The insurer wants this back in operation within five days, and the ambient in here is sitting at four degrees."$t$),
      ('S8-2', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$It covers more area but with less directional precision, which makes it the right choice for large open floor areas, ceiling spaces, and subfloor voids where you need broad coverage rather than a targeted stream.$t$,
       $t$It covers more area but with less directional precision, which makes it the right choice for large open floor areas and, once entry has been cleared, ceiling spaces and subfloor voids where you need broad coverage rather than a targeted stream.$t$),
      ('S8-3', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$The homeowner walks through with you and asks, "Why are you using so many different fans?$t$,
       $t$A licensed electrician has confirmed that the power in the wet area is off, and your equipment runs from a safe supply. The homeowner walks through with you and asks, "Why are you using so many different fans?$t$),
      ('S8-4', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$A cord with compromised insulation comes out of service immediately and gets replaced before the unit goes back on.$t$,
       $t$A unit with a damaged cord comes out of service immediately, without anyone touching the damaged part, and stays out until someone legally allowed to do that electrical work has replaced the cord.$t$),
      ('S8-5', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$If the pin meter agrees, you have wet material.$t$,
       $t$If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry. Once the asbestos, cable, pipe and power checks are clear, use the pin meter. If it agrees, you have wet material.$t$),
      ('S8-6', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$You are standing in a four-storey commercial office building on a Monday morning.$t$,
       $t$You have arrived at a four-storey commercial office building on a Monday morning.$t$),
      ('S8-7', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$Walk the loss with your thermo-hygrometer before you touch a single piece of equipment.$t$,
       $t$Once a licensed electrician has confirmed that the power is off, walk the loss with your thermo-hygrometer before you touch a single piece of equipment.$t$),
      ('S8-8', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$You arrive on Monday to find the concrete slab reading elevated moisture across the entire floor area, the plasterboard above the tiles saturated, and the ceiling void showing moisture migration across roughly half its area.$t$,
       $t$You arrive on Monday, and nobody goes into the wet area until a licensed electrician has confirmed that the power is off. Once you are in, you find the concrete slab reading elevated moisture across the entire floor area, the plasterboard above the tiles saturated, and the ceiling void showing moisture migration across roughly half its area.$t$),
      ('S8-9', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$You position the desiccant to draw process air from the ceiling void, which is the highest-humidity zone in the building, and you duct the regeneration exhaust well clear of the building's air handling intakes.$t$,
       $t$Nobody goes into the ceiling void until a licensed electrician has confirmed that the power is off and has made any solar panels and batteries safe, and a competent person has decided whether it is a confined space and what must be in place before entry. A trained standby person stays outside for every entry. Nobody lifts a ceiling tile until the asbestos, cable and pipe checks below are clear too. Once all of that is in place, you position the desiccant to draw process air from the ceiling void, which is the highest-humidity zone in the building, and you duct the regeneration exhaust well clear of the building's air handling intakes.$t$),
      ('S8-11', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$Check motor temperatures on air movers.$t$,
       $t$If one has tripped, do not reset it. Call a licensed electrician. Check motor temperatures on air movers.$t$),
      ('S8-13', 'introduction-to-applied-structural-drying',
       $t$The drying techniques lesson explains how.$t$,
       $t$If the area or its wiring is wet, nobody drills or cuts until a licensed electrician has confirmed that the power there is off. If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry. The drying techniques lesson explains how these checks are done.$t$),
      ('S8-14', 'introduction-to-applied-structural-drying',
       $t$Skipping this step and laying new flooring over a slab that is still releasing moisture is a guaranteed callback.$t$,
       $t$Nobody drills holes for probes until the asbestos, cable, pipe and power checks are clear. Skipping the slab moisture test and laying new flooring over a slab that is still releasing moisture is a guaranteed callback.$t$),
      ('S8-15', 'introduction-to-applied-structural-drying',
       $t$Walk into any water-damaged building and the first question you need to answer is not "how wet is it?"$t$,
       $t$Nobody goes into the wet area of a building until a licensed electrician has confirmed that the power is off. After that, the first question you need to answer is not "how wet is it?"$t$),
      ('S8-16', 'introduction-to-applied-structural-drying',
       $t$Get under there. A tech who has crawled a subfloor and positioned a small axial fan to push dry air across the joist bays will dry that assembly days faster than one who just blasted the floor surface from above and hoped for the best. If access is genuinely impossible, document that clearly for the assessor and adjust your drying expectations accordingly.$t$,
       $t$Nobody goes into a subfloor or roof space until a licensed electrician has confirmed that the power is off and has made any solar panels and batteries safe, and a competent person has decided whether it is a confined space and what must be in place before entry. A trained standby person stays outside for every entry. Once entry is cleared, a small axial fan positioned to push dry air across the joist bays will dry that assembly days faster than blasting the floor surface from above and hoping for the best. If entry is not cleared, or access is genuinely impossible, document that clearly for the assessor and adjust your drying expectations accordingly.$t$),
      ('S8-17', 'introduction-to-applied-structural-drying',
       $t$For wall cavities where you have scored or removed plasterboard at the base, direct the air mover into the cavity opening so airflow travels through the cavity, across wet framing and any insulation, and exits through openings at the top or through return paths at ceiling level.$t$,
       $t$For wall cavities where you have scored or removed plasterboard at the base after the asbestos, cable, pipe and power checks were clear, direct the air mover into the cavity opening so airflow travels through the cavity, across wet framing and any insulation, and exits through openings at the top or through return paths at ceiling level.$t$),
      ('S8-18', 'introduction-to-applied-structural-drying',
       $t$Once those checks are clear, take moisture readings across the full height of the wall so you can confirm where dry framing begins.$t$,
       $t$If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry. Once those checks are clear, take moisture readings across the full height of the wall so you can confirm where dry framing begins.$t$),
      ('S8-19', 'introduction-to-applied-structural-drying',
       $t$The homeowner says, "Can't you just dry it without pulling the walls apart?"$t$,
       $t$You go in once a licensed electrician has confirmed that the power is off. The homeowner says, "Can't you just dry it without pulling the walls apart?"$t$),
      ('S8-20', 'introduction-to-applied-structural-drying',
       $t$That tells you the drying system is not reaching that cavity effectively, and you need to act, whether that is repositioning equipment, adding a drying mat, or opening the wall.$t$,
       $t$That tells you the drying system is not reaching that cavity effectively, and you need to act, whether that is repositioning equipment, adding a drying mat, or, once the asbestos, cable, pipe and power checks are clear, opening the wall.$t$),
      ('S8-21', 'introduction-to-applied-structural-drying',
       $t$By the end of this course you will be able to walk into a water loss, read the building, and make decisions that hold up under insurer scrutiny.$t$,
       $t$By the end of this course you will be able to go into a water loss once the power is confirmed off, read the building, and make decisions that hold up under insurer scrutiny.$t$),
      ('S8-22', 'introduction-to-applied-structural-drying',
       $t$You lift the carpet at the corner and check the underlay.$t$,
       $t$Once a licensed electrician has confirmed that the power is off, you go in. Once the asbestos, cable, pipe and power checks are clear, you lift the carpet at the corner and check the underlay.$t$),
      ('S8-24', 'introduction-to-applied-structural-drying',
       $t$You walk in, identify the affected building components, read the moisture migration pattern from your meter readings, make a call on the plasterboard at the base of the laundry walls, set up air movers in the perimeter vortex configuration, position the dehumidifier to pull from the wettest part of the space, establish your monitoring points, photograph everything, and leave the client with a clear explanation of what happens next.$t$,
       $t$Once a licensed electrician has confirmed that the power is off, you walk in, identify the affected building components, read the moisture migration pattern from your meter readings, make a call on the plasterboard at the base of the laundry walls, set up air movers in the perimeter vortex configuration, position the dehumidifier to pull from the wettest part of the space, establish your monitoring points, photograph everything, and leave the client with a clear explanation of what happens next.$t$),
      ('S8-28', 'introduction-to-basic-carpet-cleaning-and-drying',
       $t$Lifting a corner of the carpet to assess underlay saturation is not optional, it is part of your initial inspection.$t$,
       $t$If water may have reached any power, nobody goes into the wet area until a licensed electrician has confirmed that the power is off. Before anyone lifts the carpet, find out whether the underlay, the glue or the floor underneath contains asbestos. In Australia, treat any building built or renovated before 31 December 2003 as possibly containing it. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out. You can't tell by looking. Ask for the asbestos register, and where there isn't one, as in most homes, have a competent person check. That means someone trained and experienced in identifying asbestos, not you or your crew unless you hold that training. In the ACT, it must be a licensed asbestos assessor. In New Zealand, ask an asbestos surveyor. A register may not cover what is inside walls and ceilings, so have those checked too. If nobody can confirm it, treat it as asbestos. If asbestos is suspected, stop, keep people out and call a licensed asbestos assessor or removalist. Check for hidden cables and pipes too. Once the asbestos, cable, pipe and power checks are clear, lifting a corner of the carpet to assess underlay saturation is not optional, it is part of your initial inspection.$t$),
      ('S8-29', 'introduction-to-basic-carpet-cleaning-and-drying',
       $t$Instead, you stop, you inspect, and you have a conversation with the client before anything gets wet.$t$,
       $t$Instead, you stop and step back out of the damp area. If water may have reached any power, nobody goes back in until a licensed electrician has confirmed that the power is off. Then you inspect, and you have a conversation with the client before anything gets wet.$t$),
      ('S8-30', 'introduction-to-basic-carpet-cleaning-and-drying',
       $t$If there is no safety switch on the board, flag it, and if you are using wet equipment in a moisture-affected area, that conversation with the client about electrical safety is non-negotiable.$t$,
       $t$Stay away from the switchboard when lightning or a storm is close. If water has reached it, or may have at any time, stay away from it even if it looks dry now, and call a licensed electrician. Do not go near it until they have checked it and said it is safe. Otherwise, if it is undamaged and you can reach it without going through a wet area, you can look at it, but never remove its safety panel. If there is no safety switch, flag it and do not plug in until your equipment is protected by an RCD. In a moisture-affected area, plug in only once a licensed electrician has confirmed which supply is safe to use.$t$),
      ('S8-31', 'introduction-to-basic-carpet-cleaning-and-drying',
       $t$You arrive, carry out your pre-inspection, identify the subfloor type, check the underlay condition, assess the category and class of water damage, and document what you find.$t$,
       $t$If water may have reached any power, nobody goes into the wet area until a licensed electrician has confirmed that the power is off. You arrive, carry out your pre-inspection, identify the subfloor type, check the underlay condition once the asbestos, cable, pipe and power checks are clear, assess the category and class of water damage, and document what you find.$t$),
      ('S8-32', 'introduction-to-odour-control-and-removal-techniques',
       $t$Walk in, do your odour assessment immediately, and do it fast, because you have roughly fifteen to twenty minutes before olfactory fatigue sets in and you stop noticing what the nose picked up on entry.$t$,
       $t$If water or sewage may have reached any power, nobody goes into the wet area until a licensed electrician has confirmed that the power is off. Once it is safe to go in, do your odour assessment immediately, and do it fast, because you have roughly fifteen to twenty minutes before olfactory fatigue sets in and you stop noticing what the nose picked up on entry.$t$),
      ('S8-33', 'introduction-to-odour-control-and-removal-techniques',
       $t$In this scenario, a quick check of the subfloor access might reveal the actual source, a sewage leak or a dead animal, that the sprays were never going to touch.$t$,
       $t$In this scenario, a check of the subfloor, once entry has been cleared by a licensed electrician and a competent person, might reveal the actual source, a sewage leak or a dead animal, that the sprays were never going to touch.$t$),
      ('S8-34', 'introduction-to-odour-control-and-removal-techniques',
       $t$Before you touch a single piece of poly sheeting, walk the job and identify every pathway odour can travel beyond the source zone.$t$,
       $t$Before you touch a single piece of poly sheeting, walk the job, once it is safe to go in, and identify every pathway odour can travel beyond the source zone. Do not go into a subfloor, roof space or ceiling void to do this until entry has been cleared.$t$),
      ('S8-35', 'introduction-to-odour-control-and-removal-techniques',
       $t$While you are setting that up, shut down the HVAC system before you do anything else.$t$,
       $t$While you are setting that up, turn the HVAC system off at its normal controls, or have an HVAC technician or licensed electrician isolate it, before you do anything else.$t$),
      ('S8-36', 'introduction-to-odour-control-and-removal-techniques',
       $t$That point is worth repeating because it is the most common mistake on site.$t$,
       $t$That point is worth repeating because it is the most common mistake on site. Before anyone removes, drills, cuts or opens up a lining, ceiling or floor, find out whether it contains asbestos. In Australia, treat any building built or renovated before 31 December 2003 as possibly containing it. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out. You can't tell by looking. Ask for the asbestos register, and where there isn't one, as in most homes, have a competent person check. That means someone trained and experienced in identifying asbestos, not you or your crew unless you hold that training. In the ACT, it must be a licensed asbestos assessor. In New Zealand, ask an asbestos surveyor. A register may not cover what is inside walls and ceilings, so have those checked too. If nobody can confirm it, treat it as asbestos. If asbestos is suspected, stop, keep people out and call a licensed asbestos assessor or removalist. Check for hidden cables and pipes too. If the area or its wiring is wet, nobody drills or cuts until a licensed electrician has confirmed that the power there is off. If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry.$t$),
      ('S8-37', 'introduction-to-odour-control-and-removal-techniques',
       $t$Pull a borescope if you need to.$t$,
       $t$Use a borescope if you need to, but only once the asbestos, cable, pipe and power checks are clear.$t$),
      ('S8-38', 'introduction-to-odour-control-and-removal-techniques',
       $t$If your surface treatments are not producing durable results, that is where you look next.$t$,
       $t$If your surface treatments are not producing durable results, that is where you look next. Nobody goes into a subfloor or roof space until a licensed electrician has confirmed that the power is off and has made any solar panels and batteries safe, and a competent person has decided whether it is a confined space and what must be in place before entry. A trained standby person stays outside for every entry.$t$),
      ('S8-39', 'introduction-to-odour-control-and-removal-techniques',
       $t$You explain that you need to complete a full assessment of the structure before you can give her any indication of scope, and that opening windows may have moved smoke into areas that were previously unaffected.$t$,
       $t$Firefighting water may have reached the wiring, so nobody goes into the wet area until a licensed electrician has confirmed that the power is off. You explain that you need to complete a full assessment of the structure before you can give her any indication of scope, and that opening windows may have moved smoke into areas that were previously unaffected.$t$),
      ('S8-40', 'introduction-to-odour-control-and-removal-techniques',
       $t$Pull back the carpet, check the subfloor with a borescope if access is limited, and do not sign off until your PID reading is back to within ten percent of the pre-damage baseline.$t$,
       $t$Once the asbestos, cable, pipe and power checks are clear, pull back the carpet, check the subfloor with a borescope if access is limited, and do not sign off until your PID reading is back to within ten percent of the pre-damage baseline.$t$),
      ('S8-41', 'introduction-to-odour-control-and-removal-techniques',
       $t$Before you do anything else, isolate the HVAC system, seal all registers within the affected zone, and assess the duct interior with a torch and camera.$t$,
       $t$Before you do anything else, turn the HVAC system off at its normal controls, or have an HVAC technician or licensed electrician isolate it. Then seal all registers within the affected zone, and assess the duct interior with a torch and camera from an open register. Do not go into the ceiling void or cut the duct.$t$),
      ('S8-42', 'introduction-to-odour-control-and-removal-techniques',
       $t$In these cases, the practical options are physical removal of the affected concrete layer, application of a penetrating encapsulant after thorough cleaning, or extended forced ventilation to drive off the remaining VOC load, depending on the concentration and the substrate condition.$t$,
       $t$In these cases, the practical options are physical removal of the affected concrete layer once the asbestos, cable, pipe and power checks are clear, application of a penetrating encapsulant after thorough cleaning, or extended forced ventilation to drive off the remaining VOC load, depending on the concentration and the substrate condition.$t$),
      ('S8-43', 'introduction-to-odour-control-and-removal-techniques',
       $t$You arrive, walk the site immediately, rate and map the odour, screen with a PID, and find elevated readings in the ceiling void and behind the kitchen cabinetry.$t$,
       $t$You arrive, have a licensed electrician confirm that the power is off if water may have reached it, then walk the site, rate and map the odour, and screen with a PID. Once the asbestos, cable, pipe and power checks are clear and entry has been cleared, you find elevated readings in the ceiling void and behind the kitchen cabinetry.$t$),
      ('S8-44', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$You do not enter that wet zone with equipment until you have written sign-off from a licensed electrician. While you are waiting, use that time to walk the perimeter, photograph the extent of the loss, and start your scope notes.$t$,
       $t$Nobody enters that wet zone, with or without equipment, until you have written sign-off from a licensed electrician. While you are waiting, use that time to walk the outside of the wet area on dry ground, photograph the extent of the loss, and start your scope notes.$t$),
      ('S8-45', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$On the biological side, if there is any indication the water source is Category 2 or Category 3, meaning grey water or sewage-contaminated water, your PPE goes on before you cross the threshold, not once you have had a look around.$t$,
       $t$If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician has confirmed in writing that it is safe, even if everything is dry. On the biological side, if there is any indication the water source is Category 2 or Category 3, meaning grey water or sewage-contaminated water, your PPE goes on before you cross the threshold, not once you have had a look around.$t$),
      ('S8-46', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$A good reading is not enough on its own: a licensed electrician must confirm in writing that the power is off, and entry also needs a written permit, trained people, a rescue plan and a standby person outside.$t$,
       $t$A good reading is not enough on its own: a licensed electrician must confirm in writing that the power is off and that any solar panels and batteries are safe, and entry also needs a written permit, trained people, a rescue plan and a standby person outside.$t$),
      ('S8-47', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$A good way to frame it for the customer is something like, "I need to get my gear on before I go in there, it is standard procedure for anything involving the toilet, it protects both of us."$t$,
       $t$If water may have reached any power, nobody goes in until a licensed electrician has confirmed in writing that the power is off. A good way to explain the PPE to the customer is something like, "I need to get my gear on before I go in there, it is standard procedure for anything involving the toilet, it protects both of us."$t$),
      ('S8-48', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$Before the first tool comes off the truck, the team confirms the current hazard categories for the site, the required PPE for each area, any changes to site conditions since the last shift (a new leak, a door left open overnight, a reading that has shifted), and the emergency response plan specific to this address.$t$,
       $t$Before the first tool comes off the truck, the team confirms the electrician's written power confirmation, the current hazard categories for the site, the required PPE for each area, any changes to site conditions since the last shift (a new leak, a door left open overnight, a reading that has shifted), and the emergency response plan specific to this address.$t$),
      ('S8-49', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$Before you plug in a single air mover or dehumidifier, you press the test button on that RCD and confirm it trips and resets correctly.$t$,
       $t$Before you plug in a single air mover or dehumidifier, you press the test button on your own portable RCD and confirm it trips and resets correctly.$t$),
      ('S8-50', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$You thank them, you unplug everything they have set up, and you explain calmly that domestic equipment without RCD protection in a wet environment is a real electrocution risk. Then you set up your own equipment correctly.$t$,
       $t$You thank them, keep everyone back and touch nothing until a licensed electrician has confirmed in writing that the power is off. Then you remove what they have set up, and you explain calmly that domestic equipment without RCD protection in a wet environment is a real electrocution risk. Once the electrician says which supply is safe to use, you set up your own equipment correctly.$t$),
      ('S8-51', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$If you cannot get that confirmation, your equipment stays in the van.$t$,
       $t$If you cannot get that confirmation, nobody goes into the wet area and your equipment stays in the van.$t$),
      ('S8-52', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$The correct move is to stop, ask the owner to step back, and not touch the lead or the GPO until you have confirmed the circuit is isolated.$t$,
       $t$The correct move is to stop, keep everyone out of the wet area, and not touch the lead or the GPO until a licensed electrician has confirmed in writing that the circuit is isolated.$t$),
      ('S8-53', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$Confirm isolation, then deal with the lead and the fan as contaminated equipment.$t$,
       $t$Once the electrician has confirmed in writing that the circuit is isolated, deal with the lead and the fan as contaminated equipment.$t$),
      ('S8-54', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$If a plumber arrives on site to repair the source, they need to be told the water category, the PPE requirements for the zone, and where the clean boundary is. If a builder is opening up walls in an adjacent room, they need to know whether mould containment is in place and why they cannot breach the barrier.$t$,
       $t$If a plumber arrives on site to repair the source, they stay out of the wet zone until a licensed electrician has confirmed in writing that the power is off, and they need to be told the water category, the PPE requirements for the zone, and where the clean boundary is. If a builder is opening up walls in an adjacent room, they need the asbestos, cable, pipe and power checks to be clear, and they need to know whether mould containment is in place and why they cannot breach the barrier.$t$),
      ('S8-55', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$You do not go in after him without confirmation the atmosphere is safe.$t$,
       $t$Leave the rescue to emergency services or a trained rescue team. Do not act on the urge to go in after him yourself.$t$),
      ('S8-56', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$If that test was not done before he went in, that is the incident, and you are now managing both a rescue situation and a notifiable event.$t$,
       $t$If that test, the electrician's confirmation or any other entry control was missing before he went in, that is the incident, and you are now managing both a rescue situation and a notifiable event.$t$),
      ('S8-57', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$You now know to stop at the boundary, run your site entry checklist, confirm electrical isolation in writing from a licensed electrician, have a competent person test the air from outside before anyone goes under the floor, don and inspect your Type 5/6 coveralls and full-face P3 respirator before crossing into the contaminated zone, establish negative pressure containment if mould is present, and brief your crew on the emergency response plan before extraction starts.$t$,
       $t$You now know to stop at the boundary, run your site entry checklist, have a licensed electrician confirm in writing that the power is off and any solar panels and batteries are safe, have a competent person test the air from outside, and have a written entry permit, a rescue plan and a standby person outside in place, before anyone goes under the floor, don and inspect your Type 5/6 coveralls and full-face P3 respirator before crossing into the contaminated zone, establish negative pressure containment if mould is present, and brief your crew on the emergency response plan before extraction starts.$t$),
      ('S8-60', 'introduction-to-structural-drying-concepts',
       $t$The owner is standing there and says, "The floor feels solid, it's not soft or anything, can you just dry it out and we'll be right?"$t$,
       $t$Everyone stays out of the water until a licensed electrician has confirmed that the power is off. Once that is confirmed, you go in. The owner calls from the dry doorway, "The floor feels solid, it's not soft or anything, can you just dry it out and we'll be right?"$t$),
      ('S8-61', 'introduction-to-structural-drying-concepts',
       $t$Check the wall cavity itself where you can access it. Check the ceiling space above the affected area.$t$,
       $t$The wall cavity and the ceiling space above the affected area need checking too, but not until it is safe. Before anyone drills, cuts or opens up a wall, ceiling or floor, find out whether it contains asbestos. In Australia, treat any building built or renovated before 31 December 2003 as possibly containing it. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out. You can't tell by looking. Ask for the asbestos register, and where there isn't one, as in most homes, have a competent person check. That means someone trained and experienced in identifying asbestos, not you or your crew unless you hold that training. In the ACT, it must be a licensed asbestos assessor. In New Zealand, ask an asbestos surveyor. A register may not cover what is inside walls and ceilings, so have those checked too. If nobody can confirm it, treat it as asbestos. If asbestos is suspected, stop, keep people out and call a licensed asbestos assessor or removalist. Check for hidden cables and pipes too. If the area or its wiring is wet, nobody drills or cuts until a licensed electrician has confirmed that the power there is off. If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry. Nobody goes into a subfloor, ceiling space or roof space until a licensed electrician has confirmed that the power is off and has made any solar panels and batteries safe, and a competent person has decided whether it is a confined space and what must be in place before entry. A trained standby person stays outside for every entry.$t$),
      ('S8-62', 'introduction-to-structural-drying-concepts',
       $t$Go back to an untouched wall cavity, a dry section of the subfloor away from the loss area, an undamaged run of skirting board.$t$,
       $t$Go back to an undamaged run of skirting board or an unaffected wall face. Use an untouched wall cavity or a dry section of the subfloor only once the checks and entry clearance in the building science lesson are in place.$t$),
      ('S8-63', 'introduction-to-structural-drying-concepts',
       $t$By the time you finish, you will be able to walk onto a water loss site and read the building before you touch a single piece of equipment.$t$,
       $t$By the time you finish, you will be able to go onto a water loss site, once the power is confirmed off, and read the building before you touch a single piece of equipment.$t$),
      ('S8-64', 'introduction-to-structural-drying-concepts',
       $t$You open a wall cavity and find the contamination is worse than the source water suggested.$t$,
       $t$Once the asbestos, cable, pipe and power checks are clear, you open a wall cavity and find the contamination is worse than the source water suggested.$t$),
      ('S8-65', 'introduction-to-structural-drying-concepts',
       $t$The vinyl plank flooring has lifted at the joins, the particleboard substrate underneath reads elevated on your pinless meter across a three-metre radius from the appliance, and the adjacent wall cavity is showing moisture migration at the base.$t$,
       $t$Once a licensed electrician has confirmed that the power is off, you go in. The vinyl plank flooring has lifted at the joins, the particleboard substrate underneath reads elevated on your pinless meter across a three-metre radius from the appliance, and the adjacent wall cavity is showing moisture migration at the base.$t$),
      ('S8-66', 'introduction-to-structural-drying-concepts',
       $t$On a job like this kitchen, it is easy to miss moisture that has tracked under the toe kicks of the cabinetry or into the wall cavity on the other side of the dishwasher recess.$t$,
       $t$If the safety switch has tripped, do not reset it. Call a licensed electrician. On a job like this kitchen, it is easy to miss moisture that has tracked under the toe kicks of the cabinetry or into the wall cavity on the other side of the dishwasher recess.$t$),
      ('S8-67', 'introduction-to-structural-drying-concepts',
       $t$The affected area covers the kitchen, the adjoining dining room, and has tracked under the wall into the hallway.$t$,
       $t$Nobody goes into the wet area until a licensed electrician has confirmed that the power is off. The affected area covers the kitchen, the adjoining dining room, and has tracked under the wall into the hallway.$t$),
      ('S8-68', 'introduction-to-structural-drying-concepts',
       $t$A small axial air mover introduced through an access hatch or a removed vent can make a significant difference to subfloor drying times.$t$,
       $t$Once entry has been cleared, a small axial air mover introduced through an access hatch or a removed vent can make a significant difference to subfloor drying times.$t$),
      ('S8-69', 'introduction-to-structural-drying-concepts',
       $t$If there is no subfloor access, your drying times for the particleboard will be longer and your monitoring frequency needs to reflect that.$t$,
       $t$The building science lesson explains how entry is cleared. If there is no subfloor access, your drying times for the particleboard will be longer and your monitoring frequency needs to reflect that.$t$),
      ('S8-70', 'introduction-to-structural-drying-concepts',
       $t$You walk through the building before you move anything.$t$,
       $t$Once a licensed electrician has confirmed that the power is off, you walk through the building before you move anything.$t$),
      ('S8-71', 'introduction-to-using-personal-protective-equipment',
       $t$Before you go into a confined space with chemical application, check that your goggles are seated flat with no gaps at the brow, sides, or nose.$t$,
       $t$PPE on its own never clears you to enter a subfloor, roof space or confined space. Nobody goes into a subfloor or roof space until a licensed electrician has confirmed that the power is off and has made any solar panels and batteries safe, and a competent person has decided whether it is a confined space and what must be in place before entry. A trained standby person stays outside for every entry. Once entry is cleared, and before you go in with chemicals, check that your goggles are seated flat with no gaps at the brow, sides, or nose.$t$),
      ('S8-72', 'introduction-to-using-personal-protective-equipment',
       $t$You will put a helmet on before you go into that roof space.$t$,
       $t$Once entry has been cleared, as the eye protection lesson explains, you will put a helmet on before you go into that roof space.$t$),
      ('S8-73', 'introduction-to-using-personal-protective-equipment',
       $t$If you are walking into a water-damaged building where the ceilings have been soaking for three days, you assess the overhead risk yourself before you take a single step under that structure.$t$,
       $t$If you are walking into a water-damaged building where the ceilings have been soaking for three days, you wait until a licensed electrician has confirmed that the power is off, then assess the overhead risk yourself before you take a single step under that structure.$t$),
      ('S8-74', 'introduction-to-using-personal-protective-equipment',
       $t$That is your cue to stop, look up, and make your own assessment before you walk under it.$t$,
       $t$That is your cue to stop. Nobody goes into the wet area until a licensed electrician has confirmed that the power is off. Then look up and make your own assessment before you walk under it.$t$),
      ('S8-75', 'introduction-to-using-personal-protective-equipment',
       $t$You put your helmet on, you check the deflection and any staining pattern, and if the structural risk looks real, you do not work under that section until it has been assessed properly or the material has been safely brought down in a controlled way.$t$,
       $t$You put your helmet on, you check the deflection and any staining pattern, and if the structural risk looks real, you do not work under that section until it has been assessed properly or, once the asbestos, cable, pipe and power checks are clear, a competent person has safely brought the material down in a controlled way.$t$),
      ('S8-76', 'introduction-to-using-personal-protective-equipment',
       $t$That is the moment to suit up properly, not to duck under the house in your street clothes for a "quick look."$t$,
       $t$That is the moment to stop, not to duck under the house in your street clothes for a "quick look." Nobody goes under until entry has been cleared, as the eye protection lesson explains. Then suit up properly.$t$),
      ('S8-77', 'introduction-to-using-personal-protective-equipment',
       $t$The space is tight, there is biological contamination through the soil, and the homeowner is standing at the access hatch watching you gear up.$t$,
       $t$Entry has been cleared and a trained standby person is outside. The space is tight, there is biological contamination through the soil, and the homeowner is standing at the access hatch watching you gear up.$t$),
      ('S8-78', 'introduction-to-using-personal-protective-equipment',
       $t$If you do not have spares on the vehicle, you do not enter that subfloor until you do.$t$,
       $t$If you do not have spares on the vehicle, you do not enter that subfloor until you do, and until entry has been cleared.$t$),
      ('S8-79', 'introduction-to-using-personal-protective-equipment',
       $t$On that job you need a fitted P2 or half-face respirator with a seal check done before you step in, chemical splash goggles because sewage contact with the eyes is a biological exposure event, a Type 1 helmet because that ceiling is a falling object risk, hearing protection rated for the grinder noise, nitrile gloves sealed over your Tyvek cuffs, rubber boots, and a full disposable coverall removed inside-out in the transition zone when you come out.$t$,
       $t$Before anyone steps in, a licensed electrician confirms that the power there is off and that any solar panels and batteries are safe, and the damaged ceiling is made safe. Before any cutting, a competent person confirms that the lining does not contain asbestos, and any hidden cables and pipes are located. Then, on that job you need a fitted P2 or half-face respirator with a seal check done before you step in, chemical splash goggles because sewage contact with the eyes is a biological exposure event, a Type 1 helmet because that ceiling is a falling object risk, hearing protection rated for the grinder noise, nitrile gloves sealed over your Tyvek cuffs, rubber boots, and a full disposable coverall removed inside-out in the transition zone when you come out.$t$),
      ('S8-81', 'introduction-to-water-damage-estimating',
       $t$Walk the job as if the insurer's assessor is standing right behind you asking why each line item is there, because eventually someone will be.$t$,
       $t$Nobody drills, cuts, lifts or opens a wall, floor or ceiling until the asbestos, cable, pipe and power checks are clear and a licensed electrician has confirmed that any solar panels and batteries are safe. Nobody goes into a subfloor or roof space until those power and solar checks are done, a competent person has assessed whether it is a confined space, and a trained standby person is outside. If it is a confined space, nobody goes in without a written entry permit, air testing done from outside and a rescue plan. Walk the job as if the insurer's assessor is standing right behind you asking why each line item is there, because eventually someone will be.$t$),
      ('S8-82', 'introduction-to-water-damage-estimating',
       $t$You do your walk-through and find wet readings under the kitchen cabinetry, moisture in the wall shared with the garage, and the subfloor under the vinyl is saturated across two rooms.$t$,
       $t$Once a licensed electrician has confirmed that the power is off, you do your walk-through and find wet readings under the kitchen cabinetry, moisture in the wall shared with the garage, and the subfloor under the vinyl is saturated across two rooms.$t$),
      ('S8-83', 'introduction-to-water-damage-estimating',
       $t$As you move through the property, sort what you are finding into cost categories in real time.$t$,
       $t$If water may have reached any power, nobody goes into the wet area until a licensed electrician has confirmed that the power is off. As you move through the property, sort what you are finding into cost categories in real time.$t$),
      ('S8-84', 'introduction-to-water-damage-estimating',
       $t$A common miss is electrical: if water has reached a power point, a light fitting, or a switchboard, that is a separate cost category and potentially a safety issue that needs a licensed electrician before your drying equipment goes in.$t$,
       $t$A common miss is electrical: if water has reached a power point, a light fitting, or a switchboard, that is a separate cost category and potentially a safety issue that needs a licensed electrician before anyone goes in.$t$),
      ('S8-85', 'introduction-to-water-damage-estimating',
       $t$You are looking for everything that will cost you time and money that is not obvious from a drawing: occupied tenancies that restrict your working hours, plant rooms with restricted access, lift lobbies that cannot be used for equipment movement, hazardous materials that need management, phased handback requirements that will force you to demobilise and remobilise.$t$,
       $t$If water may have reached any power, nobody goes in until a licensed electrician has confirmed that the power is off. You are looking for everything that will cost you time and money that is not obvious from a drawing: occupied tenancies that restrict your working hours, plant rooms with restricted access, lift lobbies that cannot be used for equipment movement, hazardous materials that need management, phased handback requirements that will force you to demobilise and remobilise.$t$),
      ('S8-86', 'introduction-to-water-damage-estimating',
       $t$The practical rule is simple: before you remove anything that reveals concealed damage, stop and document what you found.$t$,
       $t$The practical rule is simple: when removal reveals concealed damage, stop, check that the asbestos, cable, pipe and power checks cover what is now exposed, and document what you found.$t$),
      ('S8-88', 'introduction-to-water-damage-in-commercial-buildings',
       $t$When you walk into a commercial water damage job, the first thing you need to do is work out where the water came from.$t$,
       $t$On a commercial water damage job, nobody goes into a wet area on any floor until a licensed electrician has confirmed that the power there is off. Then the first thing you need to do is work out where the water came from.$t$),
      ('S8-89', 'introduction-to-water-damage-in-commercial-buildings',
       $t$Walk every floor below the source before you commit to a scope.$t$,
       $t$Check every floor below the source, once the power there is confirmed off, before you commit to a scope.$t$),
      ('S8-90', 'introduction-to-water-damage-in-commercial-buildings',
       $t$On a commercial loss, you probe above the ceiling line and you lift access floor tiles in the affected zone and in the zones around it. Do not wait for something to look wet before you check it.$t$,
       $t$On a commercial loss, the spaces above the ceiling line and under the access floor tiles need checking in the affected zone and in the zones around it. Before anyone lifts, probes, drills or cuts anything, a licensed electrician confirms that the power there is off and that any solar panels and batteries are safe, and you find out whether the ceiling, wall or floor contains asbestos. In Australia, treat any building built or renovated before 31 December 2003 as possibly containing it. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out. You can't tell by looking. Ask the building manager for the asbestos register, and where there isn't one, have a competent person check. That means someone trained and experienced in identifying asbestos, not you or your crew unless you hold that training. In the ACT, it must be a licensed asbestos assessor. In New Zealand, ask an asbestos surveyor. A register may not cover what is inside walls and ceilings, so have those checked too. If nobody can confirm it, treat it as asbestos. If asbestos is suspected, stop, keep people out and call a licensed asbestos assessor or removalist. Check for hidden cables and pipes too. Once those checks are clear, do not wait for something to look wet before you check it.$t$),
      ('S8-91', 'introduction-to-water-damage-in-commercial-buildings',
       $t$The facilities manager walks you to the level four bathroom and says, "The plumber has fixed the pipe, so it should just be this area here." You do a moisture check of the visible damage, then you ask to check the tenancy directly below on level three.$t$,
       $t$The facilities manager meets you in the foyer, points you to the level four bathroom and says, "The plumber has fixed the pipe, so it should just be this area here." If water may have reached any power, nobody goes into the wet area until a licensed electrician has confirmed that the power is off. Once that is confirmed, you do a moisture check of the visible damage, then you ask to check the tenancy directly below on level three.$t$),
      ('S8-92', 'introduction-to-water-damage-in-commercial-buildings',
       $t$You check anyway.$t$,
       $t$You check anyway, once the asbestos, cable, pipe and power checks are clear on that level too.$t$),
      ('S8-93', 'introduction-to-water-damage-in-commercial-buildings',
       $t$You may be running significant electrical loads across multiple floors, and that requires proper planning around the building's switchboard capacity and RCD-protected distribution, not just running extension leads from the nearest 10 A GPO.$t$,
       $t$You may be running significant electrical loads across multiple floors, and that requires a licensed electrician to plan and connect the supply around the building's switchboard capacity and RCD-protected distribution, not just running extension leads from the nearest 10 A GPO.$t$),
      ('S8-94', 'introduction-to-water-damage-in-commercial-buildings',
       $t$The assessor walks through with you and says, "We just need this put back the way it was."$t$,
       $t$Once a licensed electrician has confirmed that the power is off and the ceiling has been made safe, the assessor walks through with you and says, "We just need this put back the way it was."$t$),
      ('S8-95', 'introduction-to-water-damage-in-commercial-buildings',
       $t$By the time you finish it, you will be able to walk into a flooded office tower, a retail tenancy, or a multi-storey commercial building and read the situation clearly enough to give the right advice, set the right scope, and execute the work without creating more problems than the water already has.$t$,
       $t$By the time you finish it, you will be able, once the power is confirmed off, to go into a flooded office tower, a retail tenancy, or a multi-storey commercial building and read the situation clearly enough to give the right advice, set the right scope, and execute the work without creating more problems than the water already has.$t$),
      ('S8-96', 'introduction-to-water-damage-in-commercial-buildings',
       $t$It is a process you commit to: "I'll complete my moisture mapping assessment across all affected levels today, and I'll have a written drying timeline and scope to you and the insurer by end of business.$t$,
       $t$It is a process you commit to: "Once the electrician confirms the power is off, I'll complete my moisture mapping assessment across all affected levels today, and I'll have a written drying timeline and scope to you and the insurer by end of business.$t$),
      ('S8-97', 'introduction-to-water-damage-in-commercial-buildings',
       $t$On a multi-tenancy office building job, a scenario you will encounter is a loss adjuster calling to ask why drying has not started yet, and the honest answer is: "We completed the site induction this morning and we are waiting on the permit to work in the ceiling void above tenancy four.$t$,
       $t$On a multi-tenancy office building job, a scenario you will encounter is a loss adjuster calling to ask why drying has not started yet, and the honest answer is: "We completed the site induction this morning. We are waiting on the electrician's confirmation that the power is off, the confined space assessment and the permit to work in the ceiling void above tenancy four.$t$),
      ('S8-98', 'introduction-to-water-damage-in-commercial-buildings',
       $t$You know to pull the BMS data, map the penetration pathways, isolate the HVAC from the drying strategy until a technician has assessed it, and document any occupancy restrictions the building manager places on your equipment layout.$t$,
       $t$You know to pull the BMS data, have the power confirmed off before you map the penetration pathways, leave the HVAC out of the drying strategy until a technician has assessed it, and document any occupancy restrictions the building manager places on your equipment layout.$t$),
      ('S8-99', 'introduction-to-water-damage-in-commercial-buildings',
       $t$Check above the ceiling tiles, lift the access floor panels, and trace the penetration paths before you write your scope.$t$,
       $t$Once the asbestos, cable, pipe and power checks are clear, check above the ceiling tiles, lift the access floor panels, and trace the penetration paths before you write your scope.$t$),
      ('S8-102', 'introduction-to-water-damage-principles',
       $t$Then you do it.$t$,
       $t$If water may have reached any power, nobody goes into the wet area until a licensed electrician has confirmed that the power is off. Then you do the walk.$t$),
      ('S8-103', 'introduction-to-water-damage-principles',
       $t$If a material is structurally compromised, contaminated beyond what cleaning and treatment can resolve, or cannot reach pre-loss moisture content within the acceptable drying window, it comes out.$t$,
       $t$If a material is structurally compromised, contaminated beyond what cleaning and treatment can resolve, or cannot reach pre-loss moisture content within the acceptable drying window, it comes out once the asbestos, cable, pipe and power checks are clear.$t$),
      ('S8-104', 'introduction-to-water-damage-principles',
       $t$You take your moisture readings, you document the affected area, you classify the loss, and you follow the sequence.$t$,
       $t$Once a licensed electrician has confirmed that the power is off, you take your moisture readings, you document the affected area, you classify the loss, and you follow the sequence.$t$),
      ('S8-105', 'introduction-to-water-damage-principles',
       $t$You check the subfloor and the timber is reading 28 percent moisture content.$t$,
       $t$Nobody goes into a subfloor or roof space until a licensed electrician has confirmed that the power is off and has made any solar panels and batteries safe, and a competent person has decided whether it is a confined space and what must be in place before entry. A trained standby person stays outside for every entry. Once entry is cleared, the subfloor is checked and the timber is reading 28 percent moisture content.$t$),
      ('S8-106', 'introduction-to-water-damage-principles',
       $t$You take your moisture meter and your thermal camera into every adjoining room, including the bedroom on the other side of the laundry wall, the kitchen if it shares a wall, and the subfloor if there is access.$t$,
       $t$Once a licensed electrician has confirmed that the power is off, you take your moisture meter and your thermal camera into every adjoining room, including the bedroom on the other side of the laundry wall, the kitchen if it shares a wall, and, once entry has been cleared as the microbial lesson explains, the subfloor.$t$),
      ('S8-107', 'introduction-to-water-damage-principles',
       $t$A tech arriving at a Category 3 loss who goes straight to pulling wet carpet without checking the power situation or reading the SDS for the treatment product is creating a problem, not solving one.$t$,
       $t$A tech arriving at a Category 3 loss who goes straight to pulling wet carpet before a licensed electrician has confirmed that the power is off and the asbestos, cable, pipe and power checks are clear, or without reading the SDS for the treatment product, is creating a problem, not solving one.$t$),
      ('S8-108', 'introduction-to-water-damage-principles',
       $t$You check the moisture readings in the hallway carpet and underlay, and then lift a corner to inspect the particleboard substrate beneath.$t$,
       $t$Once a licensed electrician has confirmed that the power is off, you check the hallway carpet and underlay with a pinless meter. Once the asbestos, cable, pipe and power checks are clear, you lift a corner to inspect the particleboard substrate beneath.$t$),
      ('S8-109', 'introduction-to-water-damage-principles',
       $t$Walk the loss, identify the water source, trace the migration path, check elapsed time against the 24-to-48-hour microbial risk threshold from the S500 framework, note the ambient temperature, and record your category determination with the reasoning. If anything changes during the job, such as opening a wall cavity and finding standing water with a strong odour that was not apparent on arrival, you re-assess and re-document.$t$,
       $t$Once the site is confirmed safe to enter, walk the loss, identify the water source, trace the migration path, check elapsed time against the 24-to-48-hour microbial risk threshold from the S500 framework, note the ambient temperature, and record your category determination with the reasoning. If anything changes during the job, such as opening a wall cavity, once the asbestos, cable, pipe and power checks are clear, and finding standing water with a strong odour that was not apparent on arrival, you re-assess and re-document.$t$),
      ('S8-110', 'introduction-to-water-damage-principles',
       $t$Centrifugal air movers produce a focused, higher-pressure airflow and are suited to directing air into wall cavities, under cabinetry, and into confined spaces.$t$,
       $t$Centrifugal air movers produce a focused, higher-pressure airflow and are suited to directing air into wall cavities, under cabinetry, and into tight gaps.$t$),
      ('S8-112', 'introduction-to-water-damage-principles',
       $t$You put your PPE on before you enter the wet area, you check the SDS for the antimicrobial product in your kit before you apply it, and you assess the water category. The supply line is clean water, so Category 1, but you check the flooring and wall cavities for any sign that the water has contacted the subfloor or wall framing where biological material could be present.$t$,
       $t$You stay out of the wet area until a licensed electrician has confirmed that the power is off, you put your PPE on before you go in, you check the SDS for the antimicrobial product in your kit before you apply it, and you assess the water category. The supply line is clean water, so Category 1, but you use a pinless meter to check the flooring and wall cavities for any sign that the water has contacted the subfloor or wall framing where biological material could be present.$t$),
      ('S8-113', 'introduction-to-water-damage-restoration',
       $t$The practical starting point is a quick but deliberate site walk before any equipment goes in or any extraction starts.$t$,
       $t$If water may have reached any power, everyone stays out of the wet area until a licensed electrician has confirmed that the power is off. After that, the practical starting point is a quick but deliberate site walk before any equipment goes in or any extraction starts.$t$),
      ('S8-114', 'introduction-to-water-damage-restoration',
       $t$A register may not cover what is inside walls and ceilings, so have those checked before you cut.$t$,
       $t$A register may not cover what is inside walls and ceilings, so have those checked before anyone drills, cuts, lifts or opens anything. Check for hidden cables and pipes too. If the area or its wiring is wet, nobody drills or cuts until a licensed electrician has confirmed that the power there is off. If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry.$t$),
      ('S8-115', 'introduction-to-water-damage-restoration',
       $t$The right answer from the technician is, "I need a SWMS and a standby person before I go in there."$t$,
       $t$The right answer from the technician is, "Before I go in there, I need a licensed electrician to confirm the power is off and any solar panels and batteries are safe, the space assessed by a competent person, a SWMS and a trained standby person outside. If it is a confined space, I also need a written entry permit, the air tested from outside and a rescue plan."$t$),
      ('S8-116', 'introduction-to-water-damage-restoration',
       $t$That is exactly what the legislation requires.$t$,
       $t$Those are the controls to have in place before any subfloor or roof space entry. If the space is a confined space, the written permit, air testing, rescue plan and standby person are needed too.$t$),
      ('S8-117', 'introduction-to-water-damage-restoration',
       $t$You pull out your pin-type moisture meter and start reading the bathroom floor.$t$,
       $t$Once a licensed electrician has confirmed that the power is off, you go in. Once the asbestos, cable, pipe and power checks are clear, you pull out your pin-type moisture meter and start reading the bathroom floor.$t$),
      ('S8-118', 'introduction-to-water-damage-restoration',
       $t$That is a conversation you need to handle carefully.$t$,
       $t$Keep everyone out of the wet area until a licensed electrician has confirmed that the power is off. Then handle the conversation carefully.$t$),
      ('S8-119', 'introduction-to-water-damage-restoration',
       $t$If your moisture readings are elevated but you cannot find a plumbing failure, a roof leak, or any other intrusion pathway, stop and assess the ventilation conditions and vapour barrier before you commit to a full water damage scope.$t$,
       $t$If your moisture readings are elevated but you cannot find a plumbing failure, a roof leak, or any other intrusion pathway, stop and assess the ventilation conditions and vapour barrier, with subfloor or roof space entry cleared first, before you commit to a full water damage scope.$t$),
      ('S8-120', 'introduction-to-water-damage-restoration',
       $t$Assess it, document what you find, and factor it into the scope before you commit to a drying layout.$t$,
       $t$Have a qualified air conditioning technician check it, then document what they find and factor it into the scope before you commit to a drying layout.$t$),
      ('S8-121', 'introduction-to-water-damage-restoration',
       $t$The sequence is not negotiable: confirm the site is safe and the source is controlled, photograph pre-extraction conditions, then start the submersible pump where water depth allows.$t$,
       $t$The sequence is not negotiable: have a licensed electrician confirm that the power is off if water may have reached it, confirm the site is safe and the source is controlled, photograph pre-extraction conditions, then start the submersible pump where water depth allows.$t$),
      ('S8-122', 'introduction-to-water-damage-restoration',
       $t$Voids and cavities need attention too, using whatever tool is appropriate for the space.$t$,
       $t$Voids and cavities need attention too, once the asbestos, cable, pipe and power checks are clear, using whatever tool is appropriate for the space.$t$),
      ('S8-123', 'introduction-to-water-damage-restoration',
       $t$You pull out your moisture meter and start reading the kickboards, the base of the cabinetry, and the adjacent timber floor.$t$,
       $t$Once a licensed electrician has confirmed that the power is off, you pull out your moisture meter and start reading the kickboards, the base of the cabinetry, and the adjacent timber floor.$t$),
      ('S8-124', 'introduction-to-water-damage-restoration',
       $t$You might need more airflow directed at a specific surface, additional dehumidification capacity, or you might need to remove a vapour-retarding finish that is trapping moisture behind it.$t$,
       $t$You might need more airflow directed at a specific surface, additional dehumidification capacity, or, once the asbestos, cable, pipe and power checks are clear, you might need to remove a vapour-retarding finish that is trapping moisture behind it.$t$),
      ('S8-125', 'introduction-to-water-damage-restoration',
       $t$You check the underlay and it is soaked through.$t$,
       $t$Once a licensed electrician has confirmed that the power is off, you go in. Once the asbestos, cable, pipe and power checks are clear, you check the underlay and it is soaked through.$t$),
      ('S8-126', 'introduction-to-water-damage-restoration',
       $t$Based on area alone you would start with two to three air movers, but the wetness class and the wall involvement push that to five, with two directed along the floor-wall interface and one angled up the wet wall sections.$t$,
       $t$A licensed electrician has confirmed that the power is off and told you which supply is safe to use. Based on area alone you would start with two to three air movers, but the wetness class and the wall involvement push that to five, with two directed along the floor-wall interface and one angled up the wet wall sections.$t$),
      ('S8-127', 'introduction-to-water-damage-restoration',
       $t$You know to assess the electrical hazard before you walk into the wet area, confirm your PPE matches the water category, and check whether the source has been isolated.$t$,
       $t$You know to stay out of the wet area until a licensed electrician has confirmed that the power is off, confirm your PPE matches the water category, and check whether the source has been isolated.$t$),
      ('S8-129', 'introduction-to-water-extraction-methods',
       $t$Here is what extraction actually does and why it has to be your first priority the moment you walk onto a wet site.$t$,
       $t$Here is what extraction actually does and why it has to be your first priority once a wet site is confirmed safe to enter.$t$),
      ('S8-130', 'introduction-to-water-extraction-methods',
       $t$Before you touch anything, photograph the full extent of the affected area from multiple angles.$t$,
       $t$If water may have reached any power, nobody goes into the wet area until a licensed electrician has confirmed that the power is off. Then, before you touch anything, photograph the full extent of the affected area from multiple angles.$t$),
      ('S8-131', 'introduction-to-water-extraction-methods',
       $t$Walk the perimeter first, on your own, without gear in your hands.$t$,
       $t$Once a licensed electrician has confirmed that the power is off, walk the perimeter first, on your own, without gear in your hands.$t$),
      ('S8-132', 'introduction-to-water-extraction-methods',
       $t$The few minutes you spend confirming power isolation, checking structural stability, and pulling on the right PPE are the minutes that make everything else possible.$t$,
       $t$The time you spend having a licensed electrician confirm the power is off, checking structural stability, and pulling on the right PPE is the time that makes everything else possible.$t$),
      ('S8-133', 'introduction-to-water-extraction-methods',
       $t$If you are walking into a laundry loss or a burst pipe situation where the water is sitting 25 to 30 millimetres deep or more across the floor, get the submersible pump in first.$t$,
       $t$If you are walking into a laundry loss or a burst pipe situation where the water is sitting 25 to 30 millimetres deep or more across the floor, everyone stays out until a licensed electrician has confirmed that the power is off. Then get the submersible pump in first, run from a supply the electrician says is safe.$t$),
      ('S8-134', 'introduction-to-water-extraction-methods',
       $t$Before you drill, find out whether the wall, floor or ceiling contains asbestos.$t$,
       $t$Before you drill, cut, lift or open anything, find out whether the wall, floor or ceiling contains asbestos.$t$),
      ('S8-135', 'introduction-to-water-extraction-methods',
       $t$Once those checks are clear, drill access points, extract what you can, document what you did, and then set your drying equipment to address what remains.$t$,
       $t$If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry. Nobody goes into a subfloor, roof space or ceiling void until a licensed electrician has confirmed that the power is off and any solar panels and batteries are safe, a competent person has assessed whether it is a confined space, and a trained standby person is outside. If it is a confined space, nobody goes in without a written entry permit, air testing done from outside and a rescue plan. Once those checks are clear, drill access points, extract what you can, document what you did, and then set your drying equipment to address what remains.$t$),
      ('S8-136', 'introduction-to-water-extraction-methods',
       $t$Structural voids, wall cavities, subfloor spaces, require a different approach again, and skipping them because they are inconvenient is exactly how a job that looked finished on day three turns into a mould callback on day thirty.$t$,
       $t$Structural voids, wall cavities and subfloor spaces require a different approach again. Nobody opens or enters them until the opening-up and entry checks are clear. After that, skipping those spaces because they are inconvenient is exactly how a job that looked finished on day three turns into a mould callback on day thirty.$t$),
      ('S8-137', 'introduction-to-water-extraction-methods',
       $t$Use a pin-type meter to confirm readings at specific points and to take readings at depth in timber or wall framing.$t$,
       $t$Use a pin-type meter to confirm readings at specific points and to take readings at depth in timber or wall framing, once the asbestos, cable, pipe and power checks are clear.$t$),
      ('S8-138', 'introduction-to-water-extraction-methods',
       $t$Your job is to assess all three floor systems, not just the one that looks wet.$t$,
       $t$If water may have reached any power, nobody goes into the wet area until a licensed electrician has confirmed that the power is off. Then your job is to assess all three floor systems, not just the one that looks wet.$t$),
      ('S8-139', 'introduction-to-water-extraction-methods',
       $t$Once it is safe to enter, assess the moisture content of the joists and bearers with a pin meter, and if there is pooled water on the ground or on the top face of the bearers, use a submersible pump to remove bulk water before setting up sub-surface drying.$t$,
       $t$A trained standby person stays outside for every entry. Once it is safe to enter, assess the moisture content of the joists and bearers with a pin meter, and if there is pooled water on the ground or on the top face of the bearers, use a submersible pump to remove bulk water before setting up sub-surface drying.$t$),
      ('S8-140', 'introduction-to-water-extraction-methods',
       $t$Have I taken moisture readings in the wall bases and subfloor where accessible?$t$,
       $t$Have I taken moisture readings in the wall bases, and in the subfloor where entry has been cleared?$t$)
    ) AS v(ref, slug, old_text, new_text);
  ALTER TABLE lesson_wording ADD COLUMN lesson_id uuid;

  -- Lock the courses, then their lessons, the order the course editor uses.
  PERFORM 1 FROM lms_courses WHERE slug IN (
      'introduction-to-advanced-drying-equipment-and-methods',
      'introduction-to-applied-structural-drying',
      'introduction-to-basic-carpet-cleaning-and-drying',
      'introduction-to-odour-control-and-removal-techniques',
      'introduction-to-safety-procedures-for-water-damage-work',
      'introduction-to-structural-drying-concepts',
      'introduction-to-using-personal-protective-equipment',
      'introduction-to-water-damage-estimating',
      'introduction-to-water-damage-in-commercial-buildings',
      'introduction-to-water-damage-principles',
      'introduction-to-water-damage-restoration',
      'introduction-to-water-extraction-methods'
    ) ORDER BY slug FOR UPDATE;
  GET DIAGNOSTICS found = ROW_COUNT;
  IF found <> 12 THEN
    RAISE EXCEPTION 'Stopped: expected 12 courses, found %. Nothing was saved.', found;
  END IF;
  PERFORM 1 FROM lms_lessons l
    JOIN lms_modules m ON m.id = l.module_id
    JOIN lms_courses c ON c.id = m.course_id
    WHERE c.slug IN (SELECT slug FROM lesson_wording)
    ORDER BY l.id FOR UPDATE OF l;

  -- Check every passage before changing any.
  FOR r IN SELECT * FROM lesson_wording LOOP
    SELECT coalesce(sum((length(b) - length(replace(b, r.old_text, ''))) / length(r.old_text)), 0),
           coalesce(sum((length(b) - length(replace(b, r.new_text, ''))) / length(r.new_text)), 0),
           (array_agg(id) FILTER (WHERE strpos(b, r.old_text) > 0))[1]
      INTO has_old, has_new, target
    FROM (SELECT l.id, coalesce(l.content_body, '') AS b
          FROM lms_lessons l
          JOIN lms_modules m ON m.id = l.module_id
          JOIN lms_courses c ON c.id = m.course_id
          WHERE c.slug = r.slug) x;
    -- Some passages add to the earlier sentence or shorten it, so one wording can sit inside the other. That
    -- copy is not a separate appearance.
    has_new := has_new - (length(r.old_text) - length(replace(r.old_text, r.new_text, ''))) / length(r.new_text);
    IF has_old <> 1 OR has_new <> 0 THEN
      RAISE EXCEPTION 'Stopped: % in % holds the passage % times and its replacement % times, expected 1 and 0. Nothing was saved.', r.ref, r.slug, has_old, has_new;
    END IF;
    UPDATE lesson_wording SET lesson_id = target WHERE ref = r.ref;
  END LOOP;

  FOR r IN SELECT * FROM lesson_wording LOOP
    UPDATE lms_lessons SET content_body = replace(content_body, r.old_text, r.new_text)
      WHERE id = r.lesson_id AND strpos(content_body, r.old_text) > 0;
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed <> 1 THEN
      RAISE EXCEPTION 'Stopped: % did not change exactly one lesson. Nothing was saved.', r.ref;
    END IF;
    done := done + 1;
  END LOOP;

  -- Options are stored as {"text": ...} objects, or plain strings on older rows. Each keeps its own shape. The full stored question must match.
  FOR r IN SELECT * FROM (VALUES
      ('S8-Q12', 'introduction-to-advanced-drying-equipment-and-methods', '10fbeb1a-6208-47a5-b163-2e27a2854e65'::uuid, 1,
       $t$A non-invasive meter lights up across an entire tiled bathroom floor. What should you do next?$t$, ARRAY[$t$Declare the whole subfloor saturated now$t$, $t$Confirm using a pin meter reading$t$, $t$Log the reading and move on$t$, $t$Order desiccant plant for the room$t$], $t$Conductive materials can throw a non-invasive meter, so a pin meter confirms whether the material is actually wet.$t$,
       $t$A non-invasive meter lights up across an entire tiled bathroom floor. What should you do next?$t$, ARRAY[$t$Declare the whole subfloor fully saturated now$t$, $t$After safety checks, use a pin meter$t$, $t$Log the reading and then move on$t$, $t$Order desiccant plant for the room$t$], $t$Conductive materials can throw a non-invasive meter. Once the asbestos, cable, pipe and power checks are clear, a pin meter confirms whether the material is actually wet.$t$),
      ('S8-Q25', 'introduction-to-applied-structural-drying', 'df77f4c3-a9e4-4dcd-8393-21d6bb68d8e3'::uuid, 3,
       $t$Water has dropped into a subfloor void beneath particleboard decking. What is the most effective approach?$t$, ARRAY[$t$Stack more air movers above floor$t$, $t$Seal the void and leave it$t$, $t$Raise room temperature, ignore the void$t$, $t$Get under and push dry air$t$], $t$The void must be treated directly; if access is impossible, document that for the assessor and adjust expectations.$t$,
       $t$Water has dropped into a subfloor void beneath particleboard decking. What is the most effective approach?$t$, ARRAY[$t$Stack more air movers above the floor$t$, $t$Seal up the void and leave it$t$, $t$Raise room temperature, ignore the void$t$, $t$Once entry is cleared, dry the void$t$], $t$The void must be treated directly, but only once entry has been cleared. If entry is not cleared, or access is impossible, document that for the assessor and adjust expectations.$t$),
      ('S8-Q26', 'introduction-to-applied-structural-drying', 'df77f4c3-a9e4-4dcd-8393-21d6bb68d8e3'::uuid, 3,
       $t$At what height should a flood cut be made in saturated plasterboard?$t$, ARRAY[$t$50 to 100 mm below waterline$t$, $t$Exactly level with the visible waterline$t$, $t$Always at standard skirting board height$t$, $t$300 to 400 mm above waterline$t$], $t$Cutting above the visible waterline removes all wet material, and cutting to stud centres makes reinstatement easier.$t$,
       $t$What is the usual starting height for a flood cut in wet plasterboard?$t$, ARRAY[$t$50 to 100 mm below waterline$t$, $t$Exactly level with the visible waterline$t$, $t$Always at standard skirting board height$t$, $t$300 to 400 mm above waterline$t$], $t$Before anyone cuts, the asbestos, cable, pipe and power checks must be clear. Water rises above the visible waterline, so 300 to 400 mm above it is the usual starting height. That does not prove all the wet material is gone. Take moisture readings up the wall first, and cut higher if the wall is still wet above that height. Cutting to stud centres makes reinstatement easier.$t$),
      ('S8-Q27', 'introduction-to-applied-structural-drying', 'df77f4c3-a9e4-4dcd-8393-21d6bb68d8e3'::uuid, 2,
       $t$Room RH is 68 per cent at 17 degrees Celsius although collection volume is reasonable. What is the likely fix?$t$, ARRAY[$t$Open the windows for fresh air$t$, $t$Remove the dehumidifier from the room$t$, $t$Warm the room using a heater$t$, $t$Switch off equipment overnight to cool$t$], $t$Warm air holds more moisture, so raising the temperature toward 24 to 26 degrees Celsius lets materials release moisture faster.$t$,
       $t$Room RH is 68 per cent at 17 degrees Celsius although collection volume is reasonable. What is the likely fix?$t$, ARRAY[$t$Open the windows for some fresh air$t$, $t$Remove the dehumidifier from the room$t$, $t$Warm the room with an electric heater$t$, $t$Switch off all equipment overnight to cool$t$], $t$Warm air holds more moisture, so raising the temperature toward 24 to 26 degrees Celsius lets materials release moisture faster.$t$),
      ('S8-Q58', 'introduction-to-safety-procedures-for-water-damage-work', '8f05827b-f869-4ad4-94ab-ec2a55868311'::uuid, 3,
       $t$You find a domestic fan's lead sitting in a puddle at a GPO after a Category 2 loss. What is the correct move?$t$, ARRAY[$t$Immediately unplug the domestic fan$t$, $t$Wear rubber gloves, then unplug$t$, $t$Switch the RCD off, unplug$t$, $t$Stop, back off, confirm isolation$t$], $t$Do not assume the fan running or the RCD tripping means the circuit is safe. Confirm isolation first.$t$,
       $t$You find a domestic fan's lead sitting in a puddle at a GPO after a Category 2 loss. What is the correct move?$t$, ARRAY[$t$Immediately unplug the domestic fan yourself$t$, $t$Wear rubber gloves, then unplug$t$, $t$Switch the RCD off, then unplug$t$, $t$Stop, back off, call an electrician$t$], $t$Do not assume the fan running or the RCD tripping means the circuit is safe. Keep everyone out until a licensed electrician has confirmed in writing that the power is off.$t$),
      ('S8-Q59', 'introduction-to-safety-procedures-for-water-damage-work', '8f05827b-f869-4ad4-94ab-ec2a55868311'::uuid, 0,
       $t$Your offsider feels dizzy in a flooded subfloor and his legs are going. What is the correct response?$t$, ARRAY[$t$Keep him talking, call emergency services$t$, $t$Climb down and carry him out$t$, $t$Wait ten minutes and watch him$t$, $t$Shout instructions, then resume extraction work$t$], $t$Going in without a tested atmosphere turns one casualty into two, so you stay out and call for help.$t$,
       $t$Your offsider feels dizzy in a flooded subfloor and his legs are going. What is the correct response?$t$, ARRAY[$t$Keep him talking, call emergency services$t$, $t$Climb down and carry him out$t$, $t$Wait ten minutes and watch him$t$, $t$Shout instructions, then resume extraction work$t$], $t$Going in after him can turn one casualty into two. Stay out, call for help and leave the rescue to emergency services or a trained rescue team.$t$),
      ('S8-Q80', 'introduction-to-using-personal-protective-equipment', '980ede8e-70cb-4505-a406-2659c0ba1bd1'::uuid, 2,
       $t$A chemical splashes into a colleague's eye. For how long should you irrigate with clean running water?$t$, ARRAY[$t$Two minutes only$t$, $t$Until stinging stops$t$, $t$20 minutes, timed$t$, $t$One minute rinse$t$], $t$Rinse for 20 minutes. Never stop before 15, and do not stop early because it seems to be improving.$t$,
       $t$A chemical splashes into a colleague's eye. For how long should you irrigate with clean running water?$t$, ARRAY[$t$Two minutes only$t$, $t$Until stinging stops$t$, $t$20 minutes, timed$t$, $t$One minute rinse$t$], $t$Rinse for at least 20 minutes, and do not stop early because it seems to be improving.$t$),
      ('S8-Q87', 'introduction-to-water-damage-estimating', 'ff83777e-8b5a-4738-baeb-8ef6c9570514'::uuid, 2,
       $t$Demolition exposes a wet wall cavity that was not in the scope. What is your first step?$t$, ARRAY[$t$Remove the wet insulation, then photograph$t$, $t$Phone the insurer before taking photographs$t$, $t$Stop, then photograph and log readings$t$, $t$Finish the wall, then document everything$t$], $t$Before you remove anything that reveals concealed damage, stop and document it with photographs and readings so a supplement can be approved.$t$,
       $t$Demolition exposes a wet wall cavity that was not in the scope. What is your first step?$t$, ARRAY[$t$Remove the wet insulation, then photograph$t$, $t$Phone the insurer before taking photographs$t$, $t$Stop, redo safety checks, then record it$t$, $t$Finish the wall, then document everything$t$], $t$When removal reveals concealed damage, stop, check that the asbestos, cable, pipe and power checks cover what is now exposed, then document it with photographs and readings so a supplement can be approved.$t$),
      ('S8-Q100', 'introduction-to-water-damage-in-commercial-buildings', 'afed4ff0-b8ec-4120-acc9-7c2c71a64e6f'::uuid, 2,
       $t$The facilities manager says the leak is always in the same corner when it rains. What does the lesson say that almost always points to?$t$, ARRAY[$t$A random failure across the membrane$t$, $t$A failed hot water pressure valve$t$, $t$A failed flashing or blocked drain$t$, $t$A burst copper water supply pipe$t$], $t$A recurring leak in the same spot after rain usually means a failed flashing or a blocked drain causing ponding. Check the drains and penetration flashings and photograph them before the roofer arrives.$t$,
       $t$The facilities manager says the leak is always in the same corner when it rains. What does the lesson say that almost always points to?$t$, ARRAY[$t$A random failure across the membrane$t$, $t$A failed hot water pressure valve$t$, $t$A failed flashing or blocked drain$t$, $t$A burst copper water supply pipe$t$], $t$A recurring leak in the same spot after rain usually means a failed flashing or a blocked drain causing ponding. Stay off the roof and ask a roofing contractor to check and photograph the drains and flashings.$t$),
      ('S8-Q101', 'introduction-to-water-damage-in-commercial-buildings', 'afed4ff0-b8ec-4120-acc9-7c2c71a64e6f'::uuid, 3,
       $t$Where should you probe and lift panels on a commercial loss?$t$, ARRAY[$t$Only after something visibly looks wet$t$, $t$Only when the tenant reports leaks$t$, $t$Once drying equipment is already running$t$, $t$In affected zones and surrounding zones$t$], $t$Water hides in ceiling cavities and access floor voids, so you check the affected zone and the zones around it.$t$,
       $t$Once the asbestos, cable, pipe and power checks are clear, where should you probe and lift panels?$t$, ARRAY[$t$Only after something visibly looks wet$t$, $t$Only when the tenant reports leaks$t$, $t$Once drying equipment is already running$t$, $t$In affected zones and surrounding zones$t$], $t$Water hides in ceiling cavities and access floor voids, so once the asbestos, cable, pipe and power checks are clear you check the affected zone and the zones around it.$t$),
      ('S8-Q128', 'introduction-to-water-damage-restoration', '8a37395f-8688-419b-a124-aa13dcf057bd'::uuid, 0,
       $t$A supervisor asks you to enter a subfloor to place a hose. What do you need first?$t$, ARRAY[$t$A safe work method statement$t$, $t$Verbal approval from the owner$t$, $t$An approved quote from insurer$t$, $t$A photograph of the entry$t$], $t$Confined space entry is a high-risk activity that needs a safe work method statement before work starts.$t$,
       $t$A supervisor asks you to enter a subfloor to place a hose. What do you need first?$t$, ARRAY[$t$Power off, assessment, SWMS, standby$t$, $t$Verbal approval from the owner$t$, $t$An approved quote from insurer$t$, $t$A photograph of the entry$t$], $t$Before anyone goes in, a licensed electrician confirms the power is off and any solar panels and batteries are safe, the space is assessed, a safe work method statement is completed and a trained standby person is outside. A confined space also needs a written entry permit, air testing done from outside and a rescue plan.$t$),
      ('S8-Q141', 'introduction-to-water-extraction-methods', '8298b386-793a-44ea-b490-92f09392d353'::uuid, 1,
       $t$Standing water is 30 millimetres deep across the floor. What do you use first?$t$, ARRAY[$t$A weighted carpet wand$t$, $t$A submersible pump unit$t$, $t$A portable extractor unit$t$, $t$A truck-mounted extractor unit$t$], $t$Where water is 25 to 30 millimetres deep or more, get the submersible pump in first to remove bulk volume, then follow with wand extraction.$t$,
       $t$An electrician has confirmed the power is off. Standing water is 30 millimetres deep across the floor. What do you use first?$t$, ARRAY[$t$A weighted carpet wand$t$, $t$A submersible pump unit$t$, $t$A portable extractor unit$t$, $t$A truck-mounted extractor unit$t$], $t$Where water is 25 to 30 millimetres deep or more, get the submersible pump in first to remove bulk volume, then follow with wand extraction.$t$)
    ) AS v(ref, slug, quiz_id, correct, question, old_options, old_why, new_question, new_options, new_why)
  LOOP
    UPDATE lms_quiz_questions q
      SET question_text = r.new_question,
          options = (SELECT jsonb_agg(CASE WHEN jsonb_typeof(e.v) = 'object' THEN e.v || jsonb_build_object('text', o.t)
                                      ELSE to_jsonb(o.t) END ORDER BY o.n)
                     FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.options) = 'array' THEN q.options ELSE '[]'::jsonb END) WITH ORDINALITY AS e(v, n)
                     JOIN unnest(r.new_options) WITH ORDINALITY AS o(t, n) ON o.n = e.n),
          explanation = r.new_why
      FROM lms_quizzes z JOIN lms_courses c ON c.id = z.course_id
      WHERE q.quiz_id = z.id AND z.id = r.quiz_id AND c.slug = r.slug
        AND q.question_text = r.question AND q.correct_index = r.correct AND q.explanation = r.old_why
        AND (SELECT array_agg(coalesce(e.v ->> 'text', e.v #>> '{}') ORDER BY e.n)
             FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.options) = 'array' THEN q.options ELSE '[]'::jsonb END) WITH ORDINALITY AS e(v, n)) = r.old_options;
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed <> 1 THEN
      RAISE EXCEPTION 'Stopped: % matched % quiz questions, expected 1. Nothing was saved.', r.ref, changed;
    END IF;
    -- A second copy that already holds this wording would leave the undo unable to tell the two apart.
    SELECT count(*) INTO changed
      FROM lms_quiz_questions q JOIN lms_quizzes z ON z.id = q.quiz_id JOIN lms_courses c ON c.id = z.course_id
      WHERE z.id = r.quiz_id AND c.slug = r.slug
        AND q.question_text = r.new_question AND q.correct_index = r.correct AND q.explanation = r.new_why
        AND (SELECT array_agg(coalesce(e.v ->> 'text', e.v #>> '{}') ORDER BY e.n)
               FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.options) = 'array' THEN q.options ELSE '[]'::jsonb END) WITH ORDINALITY AS e(v, n)) = r.new_options;
    IF changed <> 1 THEN
      RAISE EXCEPTION 'Stopped: % now has % copies with the same wording, expected 1. Nothing was saved.', r.ref, changed;
    END IF;
    asked := asked + 1;
  END LOOP;

  RAISE NOTICE 'Renewal course corrections, set 7b: % passages and % quiz questions changed.', done, asked;
END $do$;

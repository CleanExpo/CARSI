-- CARSI · 23 · CHANGES DATA · Lesson safety corrections, set 5 (all sections): chemical spills, bird flu
-- gear removal, asbestos checks, antiques gloves, hospitality clearance and submerged items. 13 courses.
-- WORDING: approved by the owner on 30/12/2026, in three parts, and updated with the owner's approval on 31/12/2026. Checked by AI only. No qualified person has reviewed it.
-- Merging changes no live lesson. A live run needs its own approval from the owner.
-- Run after files 16, 18 and 20. Undo this before undoing file 20. Undo: run db/ops/write/24-revert-lesson-safety-corrections-set-5.sql.
-- Keep these courses closed in the course editor while this runs: a form opened before the run and saved
-- after it would put the other wording back.
-- Changes only lms_lessons.content_body (61 passages). No quiz, course hours, credits, enrolment, attempt or
-- learner progress row is touched.
-- Each lesson is found by its course and by the passage itself, because not all module ids for these courses are
-- on file. The passage must appear exactly once in the whole course and its replacement not at all.
-- All-or-nothing: any other state stops the run and saves nothing, including a second run.
DO $do$
DECLARE
  r record;
  found integer;
  has_old integer;
  has_new integer;
  target uuid;
  changed integer;
  done integer := 0;
BEGIN
  CREATE TEMP TABLE lesson_wording ON COMMIT DROP AS
    SELECT * FROM (VALUES
      ('S5-1a', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$The practical starting point is polyethylene enclosures. If you can see chemical storage tanks, electrical splicing zones, or storm drainage ejection outlets that have been compromised or are at risk, you erect poly barriers around them before anything else moves.$t$,
       $t$The practical starting point is keeping people out. If chemical tanks, drums, electrical splicing zones or storm drainage outlets are damaged, or might be, do not go closer to look or to put up barriers. Keep everyone out of the area, tell the site manager, and ask for the site's emergency plan, chemical register and safety data sheets. If anyone is hurt, or a container is leaking, bulging, about to fall or giving off fumes, get everyone well clear and call emergency services: 000 in Australia, 111 in New Zealand. Nobody goes in until a competent person, such as the site's chemical safety specialist or an occupational hygienist, has assessed the area, confirmed it is safe to enter and said what protection is needed. Everyone stays away from electrical splicing zones until a licensed electrician has made them safe. Only then do poly barriers go up, and only if the competent person agrees they suit the chemicals involved.$t$),
      ('S5-1b', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$the priority is supplementary high-density polyethylene membrane installation around those areas to stop further leaching into site soils.$t$,
       $t$keep your crew out and tell the site manager. An environmental consultant decides whether a high-density polyethylene membrane is needed to stop further leaching into site soils, and a specialist contractor installs it.$t$),
      ('S5-1c', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$and your containment work is what prevents a water loss from becoming$t$,
       $t$and calling in the right specialists early helps prevent a water loss from becoming$t$),
      ('S5-1d', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$First, what has the water contacted and what containment barriers need to go up right now? Second, have soils or drainage fields been compromised and does that require membrane installation, sampling, or excavation?$t$,
       $t$First, what has the water contacted, is everyone being kept out, and has a competent person assessed the area? Second, could soils or drainage fields be affected, and has an environmental consultant been called?$t$),
      ('S5-1e', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$that is your cue to slow down and assess before you start running equipment.$t$,
       $t$that is your cue to stop. Keep everyone out until a competent person has assessed the bay and confirmed it is safe to enter. No equipment goes in or runs before that.$t$),
      ('S5-1f', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$Polyethylene enclosures around chemical storage tanks, electrical splicing zones, and drainage ejection outlets are not just physical barriers for liquid,$t$,
       $t$Once a competent person has assessed the area, and a licensed electrician has made any electrical zones safe, polyethylene enclosures can go up around chemical storage tanks, electrical splicing zones and drainage outlets. They are not just physical barriers for liquid,$t$),
      ('S5-1g', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$Polyethylene enclosures, HDPE membranes, multipoint particulate sensors, these are not extras you add if the budget allows.$t$,
       $t$Keeping people out until a competent person has assessed the area comes first, then the right barriers and air monitoring. These are not extras you add if the budget allows.$t$),
      ('S5-1h', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$multipoint remote particulate alarm sensors positioned around your containment zones give you continuous real-time data on volatile organic compounds and particulate migration.$t$,
       $t$particle sensors around your containment zones show airborne dust in real time. They do not measure vapours. Volatile organic compounds need a different instrument, such as a photoionisation detector. It does not detect every chemical, so a low reading does not prove the air is safe, and some chemicals need their own sensor. An occupational hygienist decides what to monitor, where, and the reading at which work stops.$t$),
      ('S5-1i', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$and if they trigger, work stops and the zone is reassessed.$t$,
       $t$and if they trigger, work stops, everyone leaves the zone, and nobody goes back until a competent person has reassessed it.$t$),
      ('S5-1j', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$Multipoint remote particulate alarm sensors positioned around containment zones give you continuous, real-time data on what is migrating through the air. This is not optional.$t$,
       $t$Particle sensors around containment zones show airborne dust in real time. Vapours need a different instrument, such as a photoionisation detector, chosen on an occupational hygienist's advice. This monitoring is not optional.$t$),
      ('S5-1k', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$Third, multipoint air quality sensors around containment zones are there to catch VOC migration and particulate breaches in real time. If an alarm triggers during your drying operations, that is a stop-work situation until the source is identified.$t$,
       $t$Third, particle sensors around containment zones show airborne dust, and separate vapour instruments chosen by an occupational hygienist show chemical vapours. If either alarm triggers, work stops, everyone leaves the zone, and nobody goes back until a competent person has reassessed it.$t$),
      ('S5-1l', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$and you need to isolate that zone before continuing. Adjust your containment, recheck your sensor positions, and document every reading.$t$,
       $t$so stop work, get everyone out of that zone and call the occupational hygienist. Nobody goes back in, even to adjust containment or sensors, until a competent person says it is safe. Document every reading.$t$),
      ('S5-1m', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$Set the sensors, check the baseline readings, and then make the call on equipment placement and containment.$t$,
       $t$Have the hygienist set up the monitoring and confirm the baseline readings. Only then decide where the equipment and containment go.$t$),
      ('S5-1n', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$If you are pulling out contaminated insulation or flooring that has absorbed something other than clean water, flag it immediately.$t$,
       $t$If insulation or flooring may have absorbed something other than clean water, stop, leave it where it is and tell the site straight away.$t$),
      ('S5-1o', 'introduction-to-drying-industrial-and-manufacturing-sites',
       $t$the site manager walks you to the production floor and says,$t$,
       $t$the site manager meets you at the entrance and says,$t$),
      ('S5-2a', 'avian-influenza-awareness-restoration-iaq-facilities',
       $t$Your clean zone is where your equipment staging, your documentation, your PPE doffing station, and your communication with the client happens.$t$,
       $t$Your clean zone is where you stage equipment, keep your documentation, put on your PPE and talk to the client. You take PPE off somewhere else: a signposted removal area at the edge of the dirty zone, physically separate from the place where you put it on. Keep it well ventilated, with labelled bins for used PPE and a place to clean your hands. Take off your PPE and clean your hands before you step into the clean zone, and that includes toilet and meal breaks. Follow the removal steps in your workplace procedure in the same order every time, with a trained person watching you put it on and take it off, because it is easy to contaminate yourself as the gear comes off.$t$),
      ('S5-3a', 'introduction-to-water-damage-litigation-support',
       $t$Do it anyway. Random core samples taken from affected materials and sent for independent chemical analysis can identify$t$,
       $t$Being careful is right. Before anyone cuts, drills or cores a material, find out whether it contains asbestos. In Australia, treat any building built or renovated before 31 December 2003 as possibly containing it. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out. You can't tell by looking. Ask for the asbestos register, and where there isn't one, as in most homes, have a competent person check. That means someone trained and experienced in identifying asbestos, not you or your crew unless you hold that training. In the ACT, it must be a licensed asbestos assessor. In New Zealand, ask an asbestos surveyor. A register may not cover what is inside walls and ceilings, so have those checked too. If nobody can confirm it, treat it as asbestos. If asbestos is suspected, stop, keep people out and call a licensed asbestos assessor or removalist. Check for hidden cables and pipes too. If the area or its wiring is wet, nobody drills or cuts until a licensed electrician has confirmed that the power there is off. If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry. Once asbestos has been ruled out and the owner has agreed, ask a suitably qualified specialist to take the samples. Core samples of affected materials, sent for independent chemical analysis, can identify$t$),
      ('S5-3b', 'introduction-to-water-damage-litigation-support',
       $t$take samples before you start pulling materials, label them carefully with location and date, and use a laboratory$t$,
       $t$have the asbestos, cable, pipe and power checks done first, then have the samples taken before any material is removed. Make sure each one is labelled with its location and date, and use a laboratory$t$),
      ('S5-3c', 'introduction-to-water-damage-litigation-support',
       $t$Bulk debris and exhaust filtration dust collected during the job can be submitted$t$,
       $t$Once asbestos has been ruled out, bulk debris and exhaust filtration dust collected during the job can be submitted$t$),
      ('S5-3d', 'introduction-to-water-damage-litigation-support',
       $t$intrusive substrate sampling, and laboratory analysis$t$,
       $t$intrusive sampling once the asbestos, cable, pipe and power checks are clear, and laboratory analysis$t$),
      ('S5-3e', 'introduction-to-water-damage-litigation-support',
       $t$Collect the samples, submit them properly,$t$,
       $t$Have the samples collected safely, submit them properly,$t$),
      ('S5-3f', 'introduction-to-water-damage-litigation-support',
       $t$you have collected wall cavity samples during a Category 3 loss$t$,
       $t$a specialist collected wall cavity samples during a Category 3 loss$t$),
      ('S5-3g', 'introduction-to-water-damage-litigation-support',
       $t$You collect a sample from the mineral deposit at the base of the stain,$t$,
       $t$Once the asbestos, cable, pipe and power checks are clear, you ask a suitably qualified specialist to take a sample from the mineral deposit at the base of the stain,$t$),
      ('S5-4a', 'introduction-to-applied-structural-drying',
       $t$Before you start cutting, take moisture readings across the full height of the wall$t$,
       $t$Before you cut or drill, find out whether the wall contains asbestos. In Australia, treat any building built or renovated before 31 December 2003 as possibly containing it. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out. You can't tell by looking. Ask for the asbestos register, and where there isn't one, as in most homes, have a competent person check. That means someone trained and experienced in identifying asbestos, not you or your crew unless you hold that training. In the ACT, it must be a licensed asbestos assessor. In New Zealand, ask an asbestos surveyor. A register may not cover what is inside walls and ceilings, so have those checked too. If nobody can confirm it, treat it as asbestos. If asbestos is suspected, stop, keep people out and call a licensed asbestos assessor or removalist. Check for hidden cables and pipes too. If the area or its wiring is wet, nobody drills or cuts until a licensed electrician has confirmed that the power there is off. If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry. Once those checks are clear, take moisture readings across the full height of the wall$t$),
      ('S5-4b', 'introduction-to-applied-structural-drying',
       $t$Small holes are drilled at intervals, conditioned air$t$,
       $t$After the same checks, small holes are drilled at intervals, conditioned air$t$),
      ('S5-4c', 'introduction-to-water-damage-principles',
       $t$For wall cavities with wet insulation or wet framing, you need to either inject air directly into the cavity through a drilled access point or remove the lining to allow airflow to reach the material.$t$,
       $t$For wall cavities with wet insulation or wet framing, get the checks done before anyone drills or removes anything. Find out whether the lining or the insulation contains asbestos. In Australia, treat any building built or renovated before 31 December 2003 as possibly containing it. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out. You can't tell by looking. Ask for the asbestos register, and where there isn't one, as in most homes, have a competent person check. That means someone trained and experienced in identifying asbestos, not you or your crew unless you hold that training. In the ACT, it must be a licensed asbestos assessor. In New Zealand, ask an asbestos surveyor. A register may not cover what is inside walls and ceilings, so have those checked too. If nobody can confirm it, treat it as asbestos. If asbestos is suspected, stop, keep people out and call a licensed asbestos assessor or removalist. Check for hidden cables and pipes too. If the area or its wiring is wet, nobody drills or cuts until a licensed electrician has confirmed that the power there is off. If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry. Once those checks are clear, either inject air directly into the cavity through a drilled access point or remove the lining to allow airflow to reach the material.$t$),
      ('S5-4d', 'introduction-to-water-extraction-methods',
       $t$Drill access points, extract what you can,$t$,
       $t$Before you drill, find out whether the wall, floor or ceiling contains asbestos. In Australia, treat any building built or renovated before 31 December 2003 as possibly containing it. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out. You can't tell by looking. Ask for the asbestos register, and where there isn't one, as in most homes, have a competent person check. That means someone trained and experienced in identifying asbestos, not you or your crew unless you hold that training. In the ACT, it must be a licensed asbestos assessor. In New Zealand, ask an asbestos surveyor. A register may not cover what is inside walls and ceilings, so have those checked too. If nobody can confirm it, treat it as asbestos. If asbestos is suspected, stop, keep people out and call a licensed asbestos assessor or removalist. Check for hidden cables and pipes too. If the area or its wiring is wet, nobody drills or cuts until a licensed electrician has confirmed that the power there is off. If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry. Once those checks are clear, drill access points, extract what you can,$t$),
      ('S5-4e', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$For the wall assembly, you consider whether the tiles can be removed to allow direct airflow to the plasterboard, or whether you need to inject air into the wall cavity through drilled access points.$t$,
       $t$For the wall assembly, get the checks done first, because removing tiles or drilling can disturb asbestos in the tile backing, the adhesive or the wall lining. In Australia, treat any building built or renovated before 31 December 2003 as possibly containing it. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out. You can't tell by looking. Ask for the asbestos register, and where there isn't one, as in most homes, have a competent person check. That means someone trained and experienced in identifying asbestos, not you or your crew unless you hold that training. In the ACT, it must be a licensed asbestos assessor. In New Zealand, ask an asbestos surveyor. A register may not cover what is inside walls and ceilings, so have those checked too. If nobody can confirm it, treat it as asbestos. If asbestos is suspected, stop, keep people out and call a licensed asbestos assessor or removalist. Check for hidden cables and pipes too. If the area or its wiring is wet, nobody drills or cuts until a licensed electrician has confirmed that the power there is off. If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry. Once those checks are clear, you consider whether the tiles can be removed to allow direct airflow to the plasterboard, or whether you need to inject air into the wall cavity through drilled access points.$t$),
      ('S5-4f', 'introduction-to-infrared-thermography-for-drying',
       $t$If you need to understand what is happening deeper in the structure, you may need to make a physical modification, drilling an inspection hole or removing a section of material, to get your probe or camera into a position where it can actually read the layer you are concerned about.$t$,
       $t$Understanding what is happening deeper in the structure may take a physical modification, but the checks come first. Before anyone drills or removes anything, find out whether the material contains asbestos. In Australia, treat any building built or renovated before 31 December 2003 as possibly containing it. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out. You can't tell by looking. Ask for the asbestos register, and where there isn't one, as in most homes, have a competent person check. That means someone trained and experienced in identifying asbestos, not you or your crew unless you hold that training. In the ACT, it must be a licensed asbestos assessor. In New Zealand, ask an asbestos surveyor. A register may not cover what is inside walls and ceilings, so have those checked too. If nobody can confirm it, treat it as asbestos. If asbestos is suspected, stop, keep people out and call a licensed asbestos assessor or removalist. Check for hidden cables and pipes too. If the area or its wiring is wet, nobody drills or cuts until a licensed electrician has confirmed that the power there is off. If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry. Once those checks are clear, you may drill an inspection hole or remove a section of material to get your probe or camera into a position where it can actually read the layer you are concerned about.$t$),
      ('S5-4g', 'introduction-to-drying-health-care-facilities',
       $t$Your HEPA negative air machine needs to be running and verified before you start cutting, not after.$t$,
       $t$Before the first cut, find out whether the material contains asbestos. In Australia, treat any building built or renovated before 31 December 2003 as possibly containing it. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out. You can't tell by looking. Ask for the asbestos register, and where there isn't one, as in most homes, have a competent person check. That means someone trained and experienced in identifying asbestos, not you or your crew unless you hold that training. In the ACT, it must be a licensed asbestos assessor. In New Zealand, ask an asbestos surveyor. A register may not cover what is inside walls and ceilings, so have those checked too. If nobody can confirm it, treat it as asbestos. If asbestos is suspected, stop, keep people out and call a licensed asbestos assessor or removalist. Check for hidden cables and pipes too. If the area or its wiring is wet, nobody drills or cuts until a licensed electrician has confirmed that the power there is off. If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry. Then check your HEPA negative air machine. It needs to be running and verified before you start cutting, not after.$t$),
      ('S5-4h', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$Probe and assess before you commit your body weight or your team's position to any area that has been saturated.$t$,
       $t$Assess before you commit your body weight or your team's position to any area that has been saturated. Before anyone probes, drills, cuts or removes a wall, ceiling or floor lining, find out whether it contains asbestos. In Australia, treat any building built or renovated before 31 December 2003 as possibly containing it. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out. You can't tell by looking. Ask for the asbestos register, and where there isn't one, as in most homes, have a competent person check. That means someone trained and experienced in identifying asbestos, not you or your crew unless you hold that training. In the ACT, it must be a licensed asbestos assessor. In New Zealand, ask an asbestos surveyor. A register may not cover what is inside walls and ceilings, so have those checked too. If nobody can confirm it, treat it as asbestos. If asbestos is suspected, stop, keep people out and call a licensed asbestos assessor or removalist. Check for hidden cables and pipes too. If the area or its wiring is wet, nobody drills or cuts until a licensed electrician has confirmed in writing that the power there is off.$t$),
      ('S5-4i', 'introduction-to-applied-structural-drying',
       $t$You need to score the paper face or cut holes at the base of the wall to get airflow moving through the cavity.$t$,
       $t$Do not score, cut or remove anything, including the skirting board, until the asbestos, cable, pipe and power checks are clear. The drying techniques lesson explains how. You need to score the paper face or cut holes at the base of the wall to get airflow moving through the cavity.$t$),
      ('S5-4j', 'introduction-to-infrared-thermography-for-drying',
       $t$That distinction requires intrusive verification, opening the wall or ceiling to physically check.$t$,
       $t$That distinction requires intrusive verification. First, a competent person (in the ACT, a licensed asbestos assessor) confirms that the wall or ceiling does not contain asbestos, and any hidden cables and pipes are located. If the area is wet, a licensed electrician also confirms that the power there is off. If the building has solar panels or a battery, nobody drills or cuts until a licensed electrician says it is safe, even if everything is dry. Only then is the wall or ceiling opened to physically check.$t$),
      ('S5-4k', 'introduction-to-infrared-thermography-for-drying',
       $t$you have a documented reason to open the wall, confirm the finding,$t$,
       $t$you have a documented reason to have the wall opened once the asbestos, cable, pipe and power checks are clear, confirm the finding,$t$),
      ('S5-4l', 'introduction-to-drying-health-care-facilities',
       $t$Disrupting wall cavities, pulling up wet flooring, or cutting into ceiling systems releases$t$,
       $t$Before any wall, floor or ceiling is disturbed, the asbestos, cable, pipe and power checks must be clear. Disrupting wall cavities, pulling up wet flooring, or cutting into ceiling systems releases$t$),
      ('S5-4m', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$through a grout joint or a small test hole.$t$,
       $t$through a grout joint or a small test hole, but only once a competent person (in the ACT, a licensed asbestos assessor) has ruled out asbestos in the floor, including any adhesive and backing, and any hidden cables and pipes have been located. If the floor is wet, a licensed electrician must also have confirmed that the power there is off. If the building has solar panels or a battery, a licensed electrician must also have said it is safe, even if everything is dry.$t$),
      ('S5-4n', 'introduction-to-drying-hospitality-and-lodging-sites',
       $t$Think of each wing or floor as its own contained project.$t$,
       $t$Think of each wing or floor as its own contained project. Before any demolition starts, ask the builder or principal contractor to confirm in writing that the area has been checked for asbestos, that any asbestos the work could disturb has been removed, that hidden cables and pipes have been located, and that a licensed electrician has confirmed that the power there is off and that any solar panels and batteries are safe. If any asbestos was removed, ask to see the clearance certificate before work starts.$t$),
      ('S5-4o', 'introduction-to-water-extraction-methods',
       $t$If you have subfloor access, get under the house, assess the moisture content$t$,
       $t$Nobody goes under the house until a licensed electrician has confirmed that the power is off and has made any solar panels and batteries safe, and a competent person (in the ACT, a licensed asbestos assessor) has ruled out asbestos, and a competent person has decided whether the subfloor is a confined space and what must be in place before entry. Treat every flooded subfloor as a confined space. Once it is safe to enter, assess the moisture content$t$),
      ('S5-4p', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$If you cannot confirm what is in the air, you do not go in without appropriate respiratory protection rated for the suspected contaminants.$t$,
       $t$If you cannot confirm what is in the air, nobody goes in. A filter mask does not protect anyone from low oxygen.$t$),
      ('S5-4q', 'introduction-to-applied-structural-drying',
       $t$Pull the plasterboard if you need to see what you are dealing with.$t$,
       $t$If you need to see what you are dealing with, take the plasterboard off, but only once the asbestos, cable, pipe and power checks in the drying techniques lesson are clear.$t$),
      ('S5-4r', 'introduction-to-infrared-thermography-for-drying',
       $t$whether that is cutting an inspection hole,$t$,
       $t$whether that is cutting an inspection hole once the asbestos, cable, pipe and power checks are clear,$t$),
      ('S5-4s', 'introduction-to-drying-hospitality-and-lodging-sites',
       $t$Take a sample tile from a concealed area if the assessor approves it.$t$,
       $t$If a sample tile is needed, ask a heritage consultant to decide where it comes from. Before it is removed, the asbestos, cable, pipe and power checks must be clear. The asbestos check must cover the tile, its adhesive and its backing. A specialist tiler then removes it.$t$),
      ('S5-5a', 'introduction-to-restoration-of-antiques-and-fine-furnishings',
       $t$Clean cotton or nitrile gloves are non-negotiable for any direct contact with fine furniture.$t$,
       $t$Wear clean, close-fitting nitrile gloves for any direct contact with fine furniture, and change them as soon as they pick up grit. Do not lift in plain cotton gloves, because cotton slips on smooth surfaces.$t$),
      ('S5-6a', 'introduction-to-drying-hospitality-and-lodging-sites',
       $t$In a hotel or motel setting, that means getting a licensed environmental inspector through the door to run multivariate testing across the key parameters: lead particulate dust, air quality mould spore counts, and chemical VOC off-gassing. All three need to come back within the relevant indoor air quality thresholds before you declare the zone clear.$t$,
       $t$In a hotel or motel, ask an occupational hygienist, or another suitably qualified person who is independent of your company, to decide what needs checking on this job. It depends on what was there: mould if there was mould growth, lead dust if old lead paint was disturbed, vapours if chemicals were involved. If asbestos was removed, it needs its own separate clearance, which the law requires after licensed removal. You do not declare the zone clear yourself. Wait for the written result.$t$),
      ('S5-6b', 'introduction-to-drying-hospitality-and-lodging-sites',
       $t$not until the inspector signs off.$t$,
       $t$not until the hygienist confirms it in writing.$t$),
      ('S5-6c', 'introduction-to-drying-hospitality-and-lodging-sites',
       $t$The inspector's report is your evidence that the methodology worked,$t$,
       $t$The hygienist's report is your evidence that the work was checked,$t$),
      ('S5-6d', 'introduction-to-drying-hospitality-and-lodging-sites',
       $t$multivariate sensor testing across particulate, mould spore counts, and VOC off-gassing needs to happen before barriers come down,$t$,
       $t$the checks set by an independent hygienist need to be passed before barriers come down,$t$),
      ('S5-6e', 'introduction-to-drying-hospitality-and-lodging-sites',
       $t$a licensed environmental inspector has signed off where required.$t$,
       $t$an independent hygienist, or another suitably qualified person, has confirmed the result in writing.$t$),
      ('S5-6f', 'introduction-to-drying-hospitality-and-lodging-sites',
       $t$That means air quality testing, moisture readings at or below equilibrium moisture content for the materials in question, and a sign-off from whoever is accountable for the indoor environment in that zone.$t$,
       $t$That means moisture readings at or below equilibrium moisture content for the materials in question, and written confirmation from an independent occupational hygienist, or another suitably qualified person, that the checks they set have been passed. If asbestos was removed, you also need the asbestos clearance certificate.$t$),
      ('S5-6g', 'introduction-to-drying-hospitality-and-lodging-sites',
       $t$For each zone or wing that you clear,$t$,
       $t$For each zone or wing that is cleared,$t$),
      ('S5-6h', 'introduction-to-drying-hospitality-and-lodging-sites',
       $t$showing the air was tested and cleared,$t$,
       $t$showing the required checks were done and passed,$t$),
      ('S5-7a', 'introduction-to-recovery-of-submerged-items-and-contents',
       $t$approximate dimensions, and estimated weight. That last one matters more than people think.$t$,
       $t$and approximate dimensions. Weigh each item that can be lifted safely without damaging it, and record the weight. If an item is too heavy, too fragile or too contaminated to handle safely, do not lift it just to weigh it. Write down that it was not weighed, and why. The weight matters more than people think.$t$),
      ('S5-7b', 'introduction-to-recovery-of-submerged-items-and-contents',
       $t$brass drawer pull, approx. 8 kg, water line visible at 120 mm from base,$t$,
       $t$brass drawer pull, weighed at 8.2 kg, water line visible at 120 mm from base,$t$),
      ('S5-7c', 'introduction-to-recovery-of-submerged-items-and-contents',
       $t$a licensed electrician confirms that the power to the area is off,$t$,
       $t$a competent person (in the ACT, a licensed asbestos assessor) rules out asbestos, a licensed electrician confirms that the power to the area is off and makes any solar panels and batteries safe, because they can stay live when the mains are off,$t$),
      ('S5-7d', 'introduction-to-recovery-of-submerged-items-and-contents',
       $t$Australian regulations require this, and WorkSafe New Zealand expects the same.$t$,
       $t$Australian regulations require this, and WorkSafe New Zealand expects the same. Treat every flooded basement or subfloor as a confined space, so all of these controls apply. For any other space, if it is not a confined space, the competent person still decides what must be in place before anyone enters, and writes it down.$t$),
      ('S5-7e', 'introduction-to-recovery-of-submerged-items-and-contents',
       $t$you have photographed every surface, logged its weight, and noted every crack,$t$,
       $t$you have photographed every surface, logged its weight if it can be weighed safely, and noted every crack,$t$),
      ('S5-7g', 'introduction-to-recovery-of-submerged-items-and-contents',
       $t$Vacuum freeze-drying is the method for those.$t$,
       $t$Call a conservator before you choose a method for any of these delicate items. Call straight away for parchment, because it is animal skin and can shrink and distort badly as it dries. Vacuum freeze-drying is often used for soaked paper documents, but it does not suit everything, and illuminated or gilded manuscripts must not be freeze-dried.$t$),
      ('S5-7h', 'introduction-to-recovery-of-submerged-items-and-contents',
       $t$freeze-drying for delicate documents and parchments,$t$,
       $t$vacuum freeze-drying for suitable soaked paper documents, prompt advice from a conservator for parchment and photographs,$t$),
      ('S5-7i', 'introduction-to-recovery-of-submerged-items-and-contents',
       $t$approximate dimensions, weight, and condition at the time of recovery.$t$,
       $t$approximate dimensions, weight if it can be weighed safely, and condition at the time of recovery.$t$),
      ('S5-7j', 'introduction-to-recovery-of-submerged-items-and-contents',
       $t$but for irreplaceable documents it is the method that gives you the best chance$t$,
       $t$but for suitable soaked paper documents it is often the method that gives you the best chance$t$),
      ('S5-7k', 'introduction-to-recovery-of-submerged-items-and-contents',
       $t$For an appliance, it means powering it up under normal operating conditions and watching it run through its intended function.$t$,
       $t$For an appliance, do not plug it in or switch it on yourself. Water can leave it unsafe even when it looks dry. A licensed electrician must check it first. If it uses gas, a licensed gasfitter must check it too. They decide whether it can be powered up and tested.$t$)
    ) AS v(ref, slug, old_text, new_text);
  ALTER TABLE lesson_wording ADD COLUMN lesson_id uuid;

  -- Lock the courses, then their lessons, the order the course editor uses.
  PERFORM 1 FROM lms_courses WHERE slug IN (
      'avian-influenza-awareness-restoration-iaq-facilities',
      'introduction-to-advanced-drying-equipment-and-methods',
      'introduction-to-applied-structural-drying',
      'introduction-to-drying-health-care-facilities',
      'introduction-to-drying-hospitality-and-lodging-sites',
      'introduction-to-drying-industrial-and-manufacturing-sites',
      'introduction-to-infrared-thermography-for-drying',
      'introduction-to-recovery-of-submerged-items-and-contents',
      'introduction-to-restoration-of-antiques-and-fine-furnishings',
      'introduction-to-safety-procedures-for-water-damage-work',
      'introduction-to-water-damage-litigation-support',
      'introduction-to-water-damage-principles',
      'introduction-to-water-extraction-methods'
    ) ORDER BY slug FOR UPDATE;
  GET DIAGNOSTICS found = ROW_COUNT;
  IF found <> 13 THEN
    RAISE EXCEPTION 'Stopped: expected 13 courses, found %. Nothing was saved.', found;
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

  RAISE NOTICE 'Lesson corrections, set 5: % passages changed.', done;
END $do$;

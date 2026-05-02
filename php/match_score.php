<?php
// Match Score Calculator - Confidence-Weighted Intelligence
// MATCH SCORE (100 pts) =

function computeMatchScore($applicantSkills, $applicantProjects, $applicantVerifications, $requiredSkills, $experienceCount = 0) {


    $skillsMatchScore  = 0;
    $matchedSkills     = array();
    $missingSkills     = array();
    $verifiedSkillCount  = 0;  // skills proven by AI
    $crossVerifiedCount  = 0;  // skills both claimed AND proven

    if (count($requiredSkills) > 0) {
        $skillLookup = array();
        foreach ($applicantSkills as $s) {
            $name   = strtolower($s["name"]);
            $source = isset($s["source"]) ? $s["source"] : "manual";
            $conf   = isset($s["confidence"]) ? floatval($s["confidence"]) : 50;

            if (isset($skillLookup[$name])) {
                $skillLookup[$name]["cross_verified"] = true;
                if ($conf > $skillLookup[$name]["confidence"]) {
                    $skillLookup[$name]["confidence"] = $conf;
                }
            } else {
                $skillLookup[$name] = array(
                    "source"         => $source,
                    "confidence"     => $conf,
                    "cross_verified" => ($source === "both") // Treat 'both' as cross-verified
                );
            }
        }

        $totalWeightedScore = 0;
        $maxPossibleScore   = 0;

        foreach ($requiredSkills as $reqSkill) {
            $reqLower = strtolower($reqSkill);
            $maxPossibleScore += 1.0;  // max weight per skill

            if (isset($skillLookup[$reqLower])) {
                $matchedSkills[] = $reqSkill;
                $info = $skillLookup[$reqLower];

                if ($info["cross_verified"]) {
                    $weight = 1.0;    // Cross-verified: strongest
                    $crossVerifiedCount++;
                    $verifiedSkillCount++;
                } else if ($info["source"] === "ai_analyzed") {
                    $weight = 0.85;   // AI-proven only
                    $verifiedSkillCount++;
                } else {
                    $weight = 0.6;    // Manual only: unproven claim
                }

                $totalWeightedScore += $weight;
            } else {
                $missingSkills[] = $reqSkill;
            }
        }

        if ($maxPossibleScore > 0) {
            $skillsMatchScore = ($totalWeightedScore / $maxPossibleScore) * 40;
        }
    } else {
        $skillsMatchScore = 20; // No requirements = partial credit
    }

    $verificationBonus = 0;
    if (count($matchedSkills) > 0) {
        $verifiedRatio = $verifiedSkillCount / count($matchedSkills);
        $verificationBonus = round($verifiedRatio * 10);
    }

    $projectScore = 0;
    if (count($applicantProjects) > 0) {
        $totalProjectScore = 0;
        foreach ($applicantProjects as $p) {
            $totalProjectScore += floatval($p["project_score"]);
        }
        $avgProjectScore = $totalProjectScore / count($applicantProjects);
        $projectScore    = ($avgProjectScore / 100) * 30;
    }

    $verificationScore = 0;
    if (count($applicantVerifications) > 0) {
        $totalVerification = 0;
        foreach ($applicantVerifications as $v) {
            $totalVerification += floatval($v["verification_score"]);
        }
        $avgVerification   = $totalVerification / count($applicantVerifications);
        $verificationScore = ($avgVerification / 100) * 20;
    }

    $totalScore = round($skillsMatchScore + $verificationBonus + $projectScore + $verificationScore);
    if ($totalScore > 100) $totalScore = 100;

    $feedback = generateQualitativeFeedback(
        $totalScore, $missingSkills, $matchedSkills,
        $applicantProjects, $verificationScore,
        $experienceCount, $verifiedSkillCount, $crossVerifiedCount
    );

    return array(
        "match_score"    => $totalScore,
        "matched_skills" => $matchedSkills,
        "missing_skills" => $missingSkills,
        "feedback"       => $feedback
    );
}


function generateQualitativeFeedback($totalScore, $missingSkills, $matchedSkills, $applicantProjects, $verificationScore, $experienceCount, $verifiedSkillCount, $crossVerifiedCount) {
    $parts = array();

    if ($totalScore >= 75) {
        $parts[] = "Excellent match! Your verified skills and project portfolio align strongly with this role";
    } else if ($totalScore >= 50) {
        $parts[] = "Good match! You have a solid foundation for this role with room to strengthen your application";
    } else if ($totalScore >= 25) {
        $parts[] = "Moderate match. Uploading relevant projects and verifying your GitHub repos could significantly improve your standing";
    } else {
        $parts[] = "This role requires a different skill set from your current verified profile";
    }

    $totalRequired = count($matchedSkills) + count($missingSkills);
    if (count($matchedSkills) > 0 && count($missingSkills) > 0) {
        $verifiedNote = $verifiedSkillCount > 0
            ? " ({$verifiedSkillCount} AI-verified)"
            : " (self-reported - upload projects to verify)";
        $parts[] = "You matched " . count($matchedSkills) . " of {$totalRequired} required skills{$verifiedNote}. Consider learning: " . implode(", ", $missingSkills);
    } else if (count($missingSkills) > 0) {
        $parts[] = "To strengthen your application, build skills in: " . implode(", ", $missingSkills);
    } else if (count($matchedSkills) > 0) {
        if ($crossVerifiedCount == count($matchedSkills)) {
            $parts[] = "Outstanding - all required skills are cross-verified through your project portfolio";
        } else if ($verifiedSkillCount > 0) {
            $parts[] = "Great news - you possess all required skills, with {$verifiedSkillCount} verified by AI analysis";
        } else {
            $parts[] = "You listed all required skills. Tip: Upload projects using these technologies to get them AI-verified";
        }
    }

    if ($experienceCount >= 3) {
        $parts[] = "Plus: Your extensive professional background strengthens this application";
    } else if ($experienceCount >= 1) {
        $parts[] = "Plus: You have relevant work experience that adds credibility";
    }

    if (count($applicantProjects) == 0) {
        $parts[] = "Tip: Upload and analyze projects to showcase your practical experience and boost your match score";
    } else if (count($applicantProjects) <= 2) {
        $parts[] = "Tip: More analyzed projects strengthen your profile - consider uploading additional work";
    }

    if ($verificationScore < 10) {
        $parts[] = "Tip: Verify your GitHub projects to increase your trust credibility with recruiters";
    }

    return implode(". ", $parts) . ".";
}


function logMatchScore($applicantId, $jobId, $matchResult) {
    $logDir  = __DIR__ . "/logs";
    $logFile = $logDir . "/match_scores.log";

    if (!is_dir($logDir)) {
        mkdir($logDir, 0755, true);
    }

    $timestamp = date("Y-m-d H:i:s");
    $score     = $matchResult["match_score"];
    $matched   = implode(", ", $matchResult["matched_skills"]);
    $missing   = implode(", ", $matchResult["missing_skills"]);
    $feedback  = $matchResult["feedback"];

    $logEntry = "[{$timestamp}] "
        . "Applicant ID: {$applicantId} | "
        . "Job ID: {$jobId} | "
        . "Match Score: {$score}/100 | "
        . "Matched: {$matched} | "
        . "Missing: {$missing} | "
        . "Feedback: {$feedback}"
        . PHP_EOL;

    file_put_contents($logFile, $logEntry, FILE_APPEND | LOCK_EX);
}
?>

<?php

session_start();
header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Access-Control-Allow-Credentials: true");

if ($_SERVER["REQUEST_METHOD"] == "OPTIONS") {
    http_response_code(200);
    exit;
}

include "db.php";
include "auth_check.php";
include "github_verify.php";

$loggedInUserId = $_SESSION["userId"];
$userRole       = $_SESSION["role"];
$method         = $_SERVER["REQUEST_METHOD"];

$verifyProjectId = isset($_GET["verify"]) ? intval($_GET["verify"]) : 0;
$targetUserId    = isset($_GET["userId"]) ? intval($_GET["userId"]) : 0;


if ($method == "GET") {
    $ownerUserId = ($targetUserId > 0) ? $targetUserId : $loggedInUserId;

    $stmt = $conn->prepare(
        "SELECT p.*,
                pv.verification_score, pv.status AS verification_status, pv.is_fork,
                pv.ownership_score, pv.contributor_score, pv.commit_ratio,
                pv.commit_recency_score, pv.repo_activity_score, pv.documentation_score,
                pv.details AS verification_details
         FROM projects p
         LEFT JOIN project_verification pv ON p.id = pv.project_id
         WHERE p.user_id=?
         ORDER BY p.created_at DESC"
    );
    $stmt->bind_param("i", $ownerUserId);
    $stmt->execute();
    $result = $stmt->get_result();

    $projects = array();
    while ($row = mysqli_fetch_assoc($result)) {
        $row["id"]                    = intval($row["id"]);
        $row["user_id"]               = intval($row["user_id"]);
        $row["project_score"]         = floatval($row["project_score"]);
        $row["file_count"]            = intval($row["file_count"]);
        $row["code_lines"]            = intval($row["code_lines"]);
        $row["comment_lines"]         = intval($row["comment_lines"]);
        $row["has_readme"]            = intval($row["has_readme"]);
        $row["has_tests"]             = intval($row["has_tests"]);
        $row["structure_score"]       = floatval($row["structure_score"]);
        $row["verification_score"]    = floatval($row["verification_score"]);
        $row["ownership_score"]       = floatval($row["ownership_score"]);
        $row["contributor_score"]     = floatval($row["contributor_score"]);
        $row["commit_ratio"]          = floatval($row["commit_ratio"]);
        $row["commit_recency_score"]  = floatval($row["commit_recency_score"]);
        $row["repo_activity_score"]   = floatval($row["repo_activity_score"]);
        $row["documentation_score"]   = floatval($row["documentation_score"]);
        $row["is_fork"]               = intval($row["is_fork"]);

        if ($row["verification_details"] && is_string($row["verification_details"])) {
            $row["verification_details"] = json_decode($row["verification_details"], true);
        }
        if ($row["languages"] && is_string($row["languages"])) {
            $row["languages"] = json_decode($row["languages"], true);
        }
        if ($row["frameworks"] && is_string($row["frameworks"])) {
            $row["frameworks"] = json_decode($row["frameworks"], true);
        }

        $projectId    = $row["id"];
        $stmt = $conn->prepare(
            "SELECT s.name, s.category, ps.confidence
             FROM project_skills ps
             JOIN skills s ON ps.skill_id = s.id
             WHERE ps.project_id=?"
        );
        $stmt->bind_param("i", $projectId);
        $stmt->execute();
        $skillsResult = $stmt->get_result();
        $detectedSkills = array();
        while ($skillRow = mysqli_fetch_assoc($skillsResult)) {
            $skillRow["confidence"] = floatval($skillRow["confidence"]);
            $detectedSkills[] = $skillRow;
        }
        $row["skills"] = $detectedSkills;

        $projects[] = $row;
    }

    echo json_encode(array("success" => true, "projects" => $projects));
    exit;
}


if ($method == "POST") {

    if ($verifyProjectId > 0) {
        $stmt = $conn->prepare(
            "SELECT p.github_url, u.github_username
             FROM projects p
             JOIN users u ON p.user_id = u.id
             WHERE p.id=? AND p.user_id=?"
        );
        $stmt->bind_param("ii", $verifyProjectId, $loggedInUserId);
        $stmt->execute();
        $result = $stmt->get_result();
        $projectRow = mysqli_fetch_assoc($result);

        if (!$projectRow) {
            echo json_encode(array("success" => false, "message" => "Project not found"));
            exit;
        }

        $githubUrl      = $projectRow["github_url"];
        $githubUsername  = $projectRow["github_username"];

        $verification = computeVerificationScore($githubUrl, $githubUsername);

        $verifyScore       = $verification["verification_score"];
        $verifyStatus      = mysqli_real_escape_string($conn, $verification["status"]);
        $ownershipScore    = $verification["ownership_score"];
        $contributorScore  = $verification["contributor_score"];
        $commitRatio       = $verification["commit_ratio"];
        $commitRecency     = isset($verification["commit_recency_score"]) ? $verification["commit_recency_score"] : 0;
        $repoActivity      = isset($verification["repo_activity_score"]) ? $verification["repo_activity_score"] : 0;
        $docScore          = isset($verification["documentation_score"]) ? $verification["documentation_score"] : 0;
        $isForkFlag        = $verification["is_fork"] ? 1 : 0;
        $detailsJson       = mysqli_real_escape_string($conn, json_encode($verification["details"]));

        $stmt = $conn->prepare(
            "INSERT INTO project_verification
             (project_id, verification_score, status, ownership_score, contributor_score, commit_ratio, commit_recency_score, repo_activity_score, documentation_score, is_fork, details)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                verification_score=VALUES(verification_score), status=VALUES(status),
                ownership_score=VALUES(ownership_score), contributor_score=VALUES(contributor_score),
                commit_ratio=VALUES(commit_ratio), commit_recency_score=VALUES(commit_recency_score),
                repo_activity_score=VALUES(repo_activity_score), documentation_score=VALUES(documentation_score),
                is_fork=VALUES(is_fork), details=VALUES(details), last_checked=NOW()"
        );
        $stmt->bind_param("idsddddddis", $verifyProjectId, $verifyScore, $verifyStatus, $ownershipScore, $contributorScore, $commitRatio, $commitRecency, $repoActivity, $docScore, $isForkFlag, $detailsJson);
        $stmt->execute();

        echo json_encode(array("success" => true, "verification" => $verification));
        exit;
    }

    if (!isset($_FILES["file"]) || $_FILES["file"]["error"] != 0) {
        echo json_encode(array("success" => false, "message" => "ZIP file is required"));
        exit;
    }

    $projectName = isset($_POST["project_name"]) ? trim($_POST["project_name"]) : "";
    $githubUrl   = isset($_POST["github_url"])   ? trim($_POST["github_url"])   : "";

    if ($projectName == "" || $githubUrl == "") {
        echo json_encode(array("success" => false, "message" => "Project name and GitHub URL required"));
        exit;
    }

    $uploadedFilePath = $_FILES["file"]["tmp_name"];

    $analysisResult = array("skills" => array(), "project_score" => 0, "file_count" => 0);

    $curlHandle = curl_init();
    $uploadFile = new CURLFile($uploadedFilePath, "application/zip", "project.zip");
    curl_setopt($curlHandle, CURLOPT_URL, "http://localhost:5001/analyze");
    curl_setopt($curlHandle, CURLOPT_POST, true);
    curl_setopt($curlHandle, CURLOPT_POSTFIELDS, array("file" => $uploadFile));
    curl_setopt($curlHandle, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($curlHandle, CURLOPT_TIMEOUT, 60);
    $aiResponse = curl_exec($curlHandle);
    $aiStatusCode = curl_getinfo($curlHandle, CURLINFO_HTTP_CODE);
    curl_close($curlHandle);

    if ($aiStatusCode == 200 && $aiResponse) {
        $decoded = json_decode($aiResponse, true);
        if ($decoded) {
            $analysisResult = $decoded;
        }
    }

    $detectedSkills = isset($analysisResult["skills"])          ? $analysisResult["skills"]          : array();
    $projectScore   = isset($analysisResult["project_score"])   ? $analysisResult["project_score"]   : 0;
    $fileCount      = isset($analysisResult["file_count"])      ? $analysisResult["file_count"]      : 0;
    $codeLines      = isset($analysisResult["code_lines"])      ? intval($analysisResult["code_lines"])      : 0;
    $commentLines   = isset($analysisResult["comment_lines"])   ? intval($analysisResult["comment_lines"])   : 0;
    $hasReadme      = isset($analysisResult["has_readme"])      ? ($analysisResult["has_readme"] ? 1 : 0)    : 0;
    $hasTests       = isset($analysisResult["has_tests"])       ? ($analysisResult["has_tests"] ? 1 : 0)     : 0;
    $structureScore = isset($analysisResult["structure_score"]) ? floatval($analysisResult["structure_score"]) : 0;

    $stmt = $conn->prepare("SELECT github_username FROM users WHERE id=?");
    $stmt->bind_param("i", $loggedInUserId);
    $stmt->execute();
    $userResult = $stmt->get_result();
    $userRow       = mysqli_fetch_assoc($userResult);
    $githubUsername = $userRow ? $userRow["github_username"] : "";

    $escapedProjectName = mysqli_real_escape_string($conn, $projectName);
    $escapedGithubUrl   = mysqli_real_escape_string($conn, $githubUrl);

    $languages  = array();
    $frameworks = array();
    foreach ($detectedSkills as $skill) {
        if (isset($skill["type"]) && $skill["type"] == "language") {
            $languages[] = $skill["name"];
        }
        if (isset($skill["type"]) && $skill["type"] == "framework") {
            $frameworks[] = $skill["name"];
        }
    }
    $languagesJson  = json_encode($languages);
    $frameworksJson = json_encode($frameworks);

    $stmt = $conn->prepare(
        "INSERT INTO projects (user_id, project_name, github_url, project_score, languages, frameworks, file_count, code_lines, comment_lines, has_readme, has_tests, structure_score)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    $stmt->bind_param("issdssiiiiid", $loggedInUserId, $projectName, $githubUrl, $projectScore, $languagesJson, $frameworksJson, $fileCount, $codeLines, $commentLines, $hasReadme, $hasTests, $structureScore);
    $stmt->execute();
    $newProjectId = $conn->insert_id;

    foreach ($detectedSkills as $skill) {
        $skillName       = isset($skill["name"])       ? trim($skill["name"])         : "";
        $skillCategory   = isset($skill["type"])       ? trim($skill["type"])         : "general";
        $skillConfidence = isset($skill["confidence"]) ? intval($skill["confidence"]) : 50;
        if ($skillName == "") continue;

        $stmt = $conn->prepare("INSERT INTO skills (name, category) VALUES (?, ?) ON DUPLICATE KEY UPDATE category = VALUES(category)");
        $stmt->bind_param("ss", $skillName, $skillCategory);
        $stmt->execute();
        
        $stmt = $conn->prepare("SELECT id FROM skills WHERE name=?");
        $stmt->bind_param("s", $skillName);
        $stmt->execute();
        $findSkill = $stmt->get_result();
        $skillRow  = $findSkill->fetch_assoc();
        $skillId   = $skillRow["id"];

        $stmt = $conn->prepare(
            "INSERT INTO project_skills (project_id, skill_id, confidence) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE confidence=VALUES(confidence)"
        );
        $stmt->bind_param("iii", $newProjectId, $skillId, $skillConfidence);
        $stmt->execute();

        $aiSource = 'ai_analyzed';
        $stmt = $conn->prepare(
            "INSERT INTO user_skills (user_id, skill_id, confidence, source) VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE 
                confidence = GREATEST(confidence, VALUES(confidence)),
                source = IF(source = 'manual', 'aggregated', source)"
        );
        $stmt->bind_param("iiis", $loggedInUserId, $skillId, $skillConfidence, $aiSource);
        $stmt->execute();
    }

    $verification = computeVerificationScore($githubUrl, $githubUsername);

    $verifyScore       = $verification["verification_score"];
    $verifyStatus      = mysqli_real_escape_string($conn, $verification["status"]);
    $ownershipScore    = $verification["ownership_score"];
    $contributorScore  = $verification["contributor_score"];
    $commitRatio       = $verification["commit_ratio"];
    $commitRecency     = isset($verification["commit_recency_score"]) ? $verification["commit_recency_score"] : 0;
    $repoActivity      = isset($verification["repo_activity_score"]) ? $verification["repo_activity_score"] : 0;
    $docScore          = isset($verification["documentation_score"]) ? $verification["documentation_score"] : 0;
    $isForkFlag        = $verification["is_fork"] ? 1 : 0;
    $detailsJson       = mysqli_real_escape_string($conn, json_encode($verification["details"]));

    $stmt = $conn->prepare(
        "INSERT INTO project_verification
         (project_id, verification_score, status, ownership_score, contributor_score, commit_ratio, commit_recency_score, repo_activity_score, documentation_score, is_fork, details)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
            verification_score=VALUES(verification_score), status=VALUES(status),
            ownership_score=VALUES(ownership_score), contributor_score=VALUES(contributor_score),
            commit_ratio=VALUES(commit_ratio), commit_recency_score=VALUES(commit_recency_score),
            repo_activity_score=VALUES(repo_activity_score), documentation_score=VALUES(documentation_score),
            is_fork=VALUES(is_fork), details=VALUES(details), last_checked=NOW()"
    );
    $stmt->bind_param("idsddddddis", $newProjectId, $verifyScore, $verifyStatus, $ownershipScore, $contributorScore, $commitRatio, $commitRecency, $repoActivity, $docScore, $isForkFlag, $detailsJson);
    $stmt->execute();

    echo json_encode(array(
        "success" => true,
        "message" => "Project uploaded and analyzed",
        "project" => array(
            "id"              => $newProjectId,
            "project_name"    => $projectName,
            "github_url"      => $githubUrl,
            "project_score"   => $projectScore,
            "code_lines"      => $codeLines,
            "has_readme"      => $hasReadme,
            "has_tests"       => $hasTests,
            "skills"          => $detectedSkills,
            "verification"    => $verification
        )
    ));
    exit;
}

echo json_encode(array("success" => false, "message" => "Invalid request method"));
mysqli_close($conn);
?>

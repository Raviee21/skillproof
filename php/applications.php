<?php

session_start();
header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");
header("Access-Control-Allow-Methods: GET, POST, PUT, OPTIONS");
header("Access-Control-Allow-Credentials: true");

if ($_SERVER["REQUEST_METHOD"] == "OPTIONS") {
    http_response_code(200);
    exit;
}

include "db.php";
include "auth_check.php";
include "match_score.php";

$loggedInUserId = $_SESSION["userId"];
$userRole       = $_SESSION["role"];
$method         = $_SERVER["REQUEST_METHOD"];

$showMine      = isset($_GET["my"])     ? $_GET["my"]              : "";
$filterJobId   = isset($_GET["job_id"]) ? intval($_GET["job_id"])  : 0;
$applicationId = isset($_GET["id"])     ? intval($_GET["id"])      : 0;

if ($method == "GET") {

    if ($showMine == "1") {
        $stmt = $conn->prepare(
            "SELECT a.*, j.title, j.description, j.skill_level, j.job_type, j.deadline,
                    u.name AS company_name
             FROM applications a
             JOIN jobs j ON a.job_id = j.id
             JOIN users u ON j.company_id = u.id
             WHERE a.applicant_id=?
             ORDER BY a.applied_at DESC"
        );
        $stmt->bind_param("i", $loggedInUserId);
        $stmt->execute();
        $result = $stmt->get_result();
        $applications = array();
        while ($row = mysqli_fetch_assoc($result)) {
            if ($row["missing_skills"] && is_string($row["missing_skills"])) {
                $row["missing_skills"] = json_decode($row["missing_skills"], true);
            }
            $row["id"]           = intval($row["id"]);
            $row["applicant_id"] = intval($row["applicant_id"]);
            $row["job_id"]       = intval($row["job_id"]);
            unset($row["match_score"]);
            unset($row["skills_match"]);
            $applications[] = $row;
        }
        echo json_encode(array("success" => true, "applications" => $applications));
        exit;
    }

    if ($filterJobId > 0) {
        if ($userRole != "recruiter") {
            echo json_encode(array("success" => false, "message" => "Access denied"));
            exit;
        }

        $stmt = $conn->prepare(
            "SELECT id FROM jobs WHERE id=? AND company_id=?"
        );
        $stmt->bind_param("ii", $filterJobId, $loggedInUserId);
        $stmt->execute();
        $jobCheck = $stmt->get_result();
        if (mysqli_num_rows($jobCheck) == 0) {
            echo json_encode(array("success" => false, "message" => "Access denied"));
            exit;
        }

        $stmt = $conn->prepare(
            "SELECT
                a.id AS application_id, a.match_score,
                a.missing_skills, a.feedback, a.status, a.applied_at,
                u.id AS user_id, u.name, u.email, u.github_username, u.avatar_url,
                u.bio, u.created_at AS member_since,
                AVG(pv.verification_score) AS avg_verification_score,
                MAX(pv.status) AS trust_status
             FROM applications a
             JOIN users u ON a.applicant_id = u.id
             LEFT JOIN projects p ON p.user_id = u.id
             LEFT JOIN project_verification pv ON pv.project_id = p.id
             WHERE a.job_id=?
             GROUP BY a.id, u.id
             ORDER BY a.match_score DESC"
        );
        $stmt->bind_param("i", $filterJobId);
        $stmt->execute();
        $result = $stmt->get_result();

        $applicants = array();
        while ($row = mysqli_fetch_assoc($result)) {
            if ($row["missing_skills"] && is_string($row["missing_skills"])) {
                $row["missing_skills"] = json_decode($row["missing_skills"], true);
            }
            $row["application_id"]          = intval($row["application_id"]);
            $row["user_id"]                 = intval($row["user_id"]);
            $row["match_score"]             = floatval($row["match_score"]);
            $row["avg_verification_score"]  = floatval($row["avg_verification_score"]);

            $applicantUserId = $row["user_id"];
            $stmt = $conn->prepare(
                "SELECT s.name, us.confidence
                 FROM user_skills us
                 JOIN skills s ON us.skill_id = s.id
                 WHERE us.user_id=?
                 ORDER BY us.confidence DESC"
            );
            $stmt->bind_param("i", $applicantUserId);
            $stmt->execute();
            $skillsResult = $stmt->get_result();
            $applicantSkills = array();
            while ($skillRow = mysqli_fetch_assoc($skillsResult)) {
                $skillRow["confidence"] = floatval($skillRow["confidence"]);
                $applicantSkills[] = $skillRow;
            }
            $row["skills"] = $applicantSkills;

            $stmt = $conn->prepare(
                "SELECT p.project_name, p.github_url, p.project_score,
                        pv.verification_score, pv.status AS verification_status
                 FROM projects p
                 LEFT JOIN project_verification pv ON pv.project_id = p.id
                 WHERE p.user_id=?"
            );
            $stmt->bind_param("i", $applicantUserId);
            $stmt->execute();
            $projectResult = $stmt->get_result();
            $applicantProjects = array();
            while ($projectRow = mysqli_fetch_assoc($projectResult)) {
                $projectRow["project_score"]      = floatval($projectRow["project_score"]);
                $projectRow["verification_score"] = floatval($projectRow["verification_score"]);
                $applicantProjects[] = $projectRow;
            }
            $row["projects"] = $applicantProjects;

            $applicants[] = $row;
        }

        echo json_encode(array("success" => true, "applicants" => $applicants));
        exit;
    }

    echo json_encode(array("success" => false, "message" => "Missing parameters"));
    exit;
}

if ($method == "POST") {
    if ($userRole != "applicant") {
        echo json_encode(array("success" => false, "message" => "Insufficient permissions"));
        exit;
    }

    $body   = json_decode(file_get_contents("php://input"), true);
    $applyJobId = isset($body["job_id"]) ? intval($body["job_id"]) : 0;

    if ($applyJobId == 0) {
        echo json_encode(array("success" => false, "message" => "Job ID required"));
        exit;
    }

    $stmt = $conn->prepare(
        "SELECT * FROM jobs WHERE id=? AND is_active=1"
    );
    $stmt->bind_param("i", $applyJobId);
    $stmt->execute();
    $jobResult = $stmt->get_result();
    $job = mysqli_fetch_assoc($jobResult);

    if (!$job) {
        echo json_encode(array("success" => false, "message" => "Job not found"));
        exit;
    }

    $requiredSkills = array();
    if ($job["required_skills"] && is_string($job["required_skills"])) {
        $requiredSkills = json_decode($job["required_skills"], true);
    }

    $stmt = $conn->prepare(
        "SELECT id FROM applications WHERE applicant_id=? AND job_id=?"
    );
    $stmt->bind_param("ii", $loggedInUserId, $applyJobId);
    $stmt->execute();
    $existCheck = $stmt->get_result();
    if (mysqli_num_rows($existCheck) > 0) {
        echo json_encode(array("success" => false, "message" => "You have already applied for this job"));
        exit;
    }

    if ($job["deadline"] && $job["deadline"] != "" && $job["deadline"] < date("Y-m-d")) {
        echo json_encode(array("success" => false, "message" => "Application deadline has passed"));
        exit;
    }

    $stmt = $conn->prepare(
        "SELECT s.name, us.confidence, us.source
         FROM user_skills us
         JOIN skills s ON us.skill_id = s.id
         WHERE us.user_id=?"
    );
    $stmt->bind_param("i", $loggedInUserId);
    $stmt->execute();
    $skillsResult = $stmt->get_result();
    $mySkills = array();
    while ($skillRow = mysqli_fetch_assoc($skillsResult)) {
        $mySkills[] = $skillRow;
    }

    $stmt = $conn->prepare(
        "SELECT project_score FROM projects WHERE user_id=?"
    );
    $stmt->bind_param("i", $loggedInUserId);
    $stmt->execute();
    $projectResult = $stmt->get_result();
    $myProjects = array();
    while ($projectRow = mysqli_fetch_assoc($projectResult)) {
        $myProjects[] = $projectRow;
    }

    $stmt = $conn->prepare(
        "SELECT pv.verification_score
         FROM project_verification pv
         JOIN projects p ON pv.project_id = p.id
         WHERE p.user_id=?"
    );
    $stmt->bind_param("i", $loggedInUserId);
    $stmt->execute();
    $verifyResult = $stmt->get_result();
    $myVerifications = array();
    while ($verificationRow = mysqli_fetch_assoc($verifyResult)) {
        $myVerifications[] = $verificationRow;
    }

    $stmt = $conn->prepare("SELECT COUNT(*) AS cnt FROM experiences WHERE user_id=?");
    $stmt->bind_param("i", $loggedInUserId);
    $stmt->execute();
    $expResult = $stmt->get_result();
    $expRow = mysqli_fetch_assoc($expResult);
    $experienceCount = intval($expRow["cnt"]);

    // Compute match score (confidence-weighted: Skills 40 + Verification Bonus 10 + Projects 30 + Trust 20)
    $matchResult = computeMatchScore($mySkills, $myProjects, $myVerifications, $requiredSkills, $experienceCount);

    // Log match score to text file for audit trail
    logMatchScore($loggedInUserId, $applyJobId, $matchResult);

    $finalMatchScore   = $matchResult["match_score"];
    $missingSkillsJson = json_encode($matchResult["missing_skills"]);

    $stmt = $conn->prepare(
        "INSERT INTO applications (applicant_id, job_id, match_score, missing_skills, feedback)
         VALUES (?, ?, ?, ?, ?)"
    );
    $stmt->bind_param("iidss", $loggedInUserId, $applyJobId, $finalMatchScore, $missingSkillsJson, $matchResult["feedback"]);
    $stmt->execute();

    echo json_encode(array(
        "success"  => true,
        "message"  => "Application submitted",
        "feedback" => $matchResult["feedback"]
    ));
    exit;
}

if ($method == "PUT") {
    if ($userRole != "recruiter") {
        echo json_encode(array("success" => false, "message" => "Insufficient permissions"));
        exit;
    }

    $body      = json_decode(file_get_contents("php://input"), true);
    $newStatus = isset($body["status"]) ? trim($body["status"]) : "";

    $validStatuses = array("pending", "reviewed", "shortlisted", "rejected");
    if (!in_array($newStatus, $validStatuses)) {
        echo json_encode(array("success" => false, "message" => "Invalid status"));
        exit;
    }

    $stmt = $conn->prepare(
        "UPDATE applications a
         JOIN jobs j ON a.job_id = j.id
         SET a.status = ?
         WHERE a.id=? AND j.company_id=?"
    );
    $stmt->bind_param("sii", $newStatus, $applicationId, $loggedInUserId);
    $stmt->execute();

    echo json_encode(array(
        "success" => true,
        "message" => "Status updated"
    ));
    exit;
}

echo json_encode(array("success" => false, "message" => "Invalid request method"));
mysqli_close($conn);
?>

import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

import javax.xml.parsers.DocumentBuilderFactory;
import java.io.File;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * State-machine coverage gate driven by the aggregate JaCoCo XML report.
 * Fails the build when any required state-machine class or method is not fully covered.
 */
public final class CoverageGate {

    private record Requirement(String className, String methodName, int maxMissedLines, int maxMissedBranches) {
    }

    private static Requirement classRule(String className) {
        return new Requirement(className, null, 0, 0);
    }

    private static Requirement methodRule(String className, String methodName) {
        return new Requirement(className, methodName, 0, 0);
    }

    public static void main(String[] args) throws Exception {
        if (args.length < 1) {
            throw new IllegalArgumentException("jacoco.xml path is required");
        }
        File report = new File(args[0]);
        if (!report.isFile()) {
            throw new IllegalStateException("JaCoCo aggregate report not found: " + report.getAbsolutePath());
        }
        DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
        factory.setFeature("http://apache.org/xml/features/nonvalidating/load-external-dtd", false);
        factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
        factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
        factory.setValidating(false);
        Document document = factory.newDocumentBuilder().parse(report);
        Map<String, Element> classes = new LinkedHashMap<>();
        NodeList classNodes = document.getElementsByTagName("class");
        for (int i = 0; i < classNodes.getLength(); i++) {
            Element element = (Element) classNodes.item(i);
            classes.put(element.getAttribute("name"), element);
        }

        List<Requirement> requirements = buildRequirements();
        List<String> failures = new ArrayList<>();
        for (Requirement requirement : requirements) {
            Element classElement = classes.get(requirement.className());
            if (classElement == null) {
                failures.add("missing class in report: " + requirement.className());
                continue;
            }
            if (requirement.methodName() == null) {
                int[] counters = counters(classElement);
                check(requirement, requirement.className(), counters, failures);
                continue;
            }
            boolean found = false;
            NodeList methods = classElement.getElementsByTagName("method");
            for (int i = 0; i < methods.getLength(); i++) {
                Element method = (Element) methods.item(i);
                if (requirement.methodName().equals(method.getAttribute("name"))) {
                    found = true;
                    check(requirement, requirement.className() + "#" + requirement.methodName(),
                            counters(method), failures);
                }
            }
            if (!found) {
                failures.add("missing method in report: " + requirement.className() + "#" + requirement.methodName());
            }
        }

        if (!failures.isEmpty()) {
            System.err.println("State-machine coverage gate failed:");
            for (String failure : failures) {
                System.err.println(" - " + failure);
            }
            System.exit(1);
        }
        System.out.println("State-machine coverage gate passed: " + requirements.size() + " requirement(s) at 100%.");
    }

    private static void check(Requirement requirement, String label, int[] counters, List<String> failures) {
        int missedLines = counters[0];
        int missedBranches = counters[1];
        if (missedLines > requirement.maxMissedLines() || missedBranches > requirement.maxMissedBranches()) {
            failures.add(label + " missedLines=" + missedLines + " missedBranches=" + missedBranches);
        }
    }

    private static int[] counters(Element element) {
        int missedLines = 0;
        int missedBranches = 0;
        NodeList children = element.getChildNodes();
        for (int i = 0; i < children.getLength(); i++) {
            if (!(children.item(i) instanceof Element child) || !"counter".equals(child.getTagName())) {
                continue;
            }
            if ("LINE".equals(child.getAttribute("type"))) {
                missedLines = Integer.parseInt(child.getAttribute("missed"));
            } else if ("BRANCH".equals(child.getAttribute("type"))) {
                missedBranches = Integer.parseInt(child.getAttribute("missed"));
            }
        }
        return new int[]{missedLines, missedBranches};
    }

    private static List<Requirement> buildRequirements() {
        List<Requirement> rules = new ArrayList<>();
        String instance = "com/buukle/agent/instance/service/";
        String orchestration = "com/buukle/agent/runtime/orchestration/";
        String kernel = "com/buukle/agent/runtime/kernel/runner/";

        rules.add(classRule(instance + "impl/RunServiceImpl"));
        rules.add(classRule(instance + "impl/RunSuspensionServiceImpl"));
        rules.add(classRule(instance + "PendingWaitService"));
        rules.add(classRule(orchestration + "wait/WaitResumeDispatcher"));
        rules.add(classRule(orchestration + "wait/PendingWaitWakeScheduler"));
        rules.add(classRule(orchestration + "wait/WaitWakeTask"));
        rules.add(classRule(orchestration + "wait/WaitingRunReconciler"));
        rules.add(classRule(orchestration + "background/BackgroundJobNotificationListener"));

        String listener = orchestration + "handler/RuntimeEventListener";
        for (String method : List.of(
                "onEvent", "transformForFrontend", "wrapReasoning", "toolCallSubType", "compactSubType",
                "sessionSubType", "runSubType", "onChromeCommand", "handleRunLifecycle", "retryTitle",
                "stampRunStatus", "handleFlow", "handleCompaction", "handleClarification",
                "handleToolApproval", "flushReasoning", "handleSessionLifecycle")) {
            rules.add(methodRule(listener, method));
        }

        String chat = orchestration + "service/ChatRuntimeService";
        for (String method : List.of(
                "stopSession", "stopRun", "stopRunInternal", "publishCancelled",
                "dismissPendingClarifications", "resolveToolApproval")) {
            rules.add(methodRule(chat, method));
        }

        rules.add(methodRule(kernel + "SessionRunner", "handleRetryLaterTurn"));
        return rules;
    }
}

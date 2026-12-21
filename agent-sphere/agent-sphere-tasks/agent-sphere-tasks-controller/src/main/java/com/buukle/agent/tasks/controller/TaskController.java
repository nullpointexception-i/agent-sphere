package com.buukle.agent.tasks.controller;


import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.sso.spi.CallerAuth;
import com.buukle.agent.tasks.dtvo.CreateTaskDTO;
import com.buukle.agent.tasks.dtvo.TaskVO;
import com.buukle.agent.tasks.service.AgentTaskService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Goal-driven multi-turn tasks (external open API; the business layer authenticates with
 * code+subject+businessType and resolves the target tenant with tenantCode).
 */
@RestController
@RequestMapping(ApiPrefix.V1 + "/api/tasks")
@RequiredArgsConstructor
public class TaskController extends BaseController {

    private final AgentTaskService taskService;

    @PostMapping
    public ResponseEntity<TaskVO> submit(@Valid @RequestBody CreateTaskDTO dto) {
        CallerAuth auth = CallerAuth.of(dto.getCode(), dto.getSubject(), dto.getBusinessType());
        return created(taskService.submit(dto, auth));
    }

    @GetMapping("/{id}")
    public ResponseEntity<TaskVO> get(@PathVariable Long id,
                                      @RequestParam String code,
                                      @RequestParam String subject,
                                      @RequestParam String businessType,
                                      @RequestParam String tenantCode,
                                      @RequestParam(required = false) Integer logOffset,
                                      @RequestParam(required = false) Integer toolLogOffset) {
        return ok(taskService.get(id, logOffset, toolLogOffset,
                CallerAuth.of(code, subject, businessType), tenantCode));
    }

    @PostMapping("/{id}/stop")
    public ResponseEntity<?> stop(@PathVariable Long id,
                                  @RequestParam String code,
                                  @RequestParam String subject,
                                  @RequestParam String businessType,
                                  @RequestParam String tenantCode) {
        taskService.stop(id, CallerAuth.of(code, subject, businessType), tenantCode);
        return ok();
    }
}

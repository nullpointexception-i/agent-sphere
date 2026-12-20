package com.buukle.agent.capability.builtin.controller;


import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.capability.builtin.service.BuiltinToolService;
import com.buukle.agent.common.util.BaseController;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPrefix.V1 + "/capability/builtin")
@RequiredArgsConstructor
public class BuiltinToolController extends BaseController {
    private final BuiltinToolService builtinToolService;

    @GetMapping
    public ResponseEntity<?> list(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        // Legacy full-list shape when pagination params are absent (binding pickers).
        if (page == null || size == null) {
            return ok(builtinToolService.listBuiltinTools());
        }
        return ok(builtinToolService.pageBuiltinTools(page, size));
    }

}

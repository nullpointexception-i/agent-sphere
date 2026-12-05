package com.buukle.agent.device.controller;

import com.buukle.agent.common.constant.ApiPaths;
import com.buukle.agent.device.service.DeviceAuthInterceptor;
import com.buukle.agent.device.service.DeviceConnectionAuthInterceptor;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Registers device-token authentication for the device connection endpoints. */
@Configuration
@RequiredArgsConstructor
public class DeviceConnectionWebConfig implements WebMvcConfigurer {

    private final DeviceConnectionAuthInterceptor deviceConnectionAuthInterceptor;
    private final DeviceAuthInterceptor deviceAuthInterceptor;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(deviceConnectionAuthInterceptor)
                .addPathPatterns(ApiPaths.DEVICE_CONNECTION_SELF,
                        ApiPaths.DEVICE_CONNECTION_SELF + "/**");
        registry.addInterceptor(deviceAuthInterceptor)
                .addPathPatterns(ApiPaths.DEVICE_SELF,
                        ApiPaths.DEVICE_SELF + "/**");
    }
}

package com.edcode.edkart;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest
@ActiveProfiles("test")
class EdkartApplicationTests extends TestSecurityProperties {

	@Test
	void contextLoads() {
	}

}

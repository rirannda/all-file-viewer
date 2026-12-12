package io.github.rirannda.milfile;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35)
public class FormatTest {
    @Test public void dispatch() {
        assertEquals(Format.ARCHIVE, Format.guess("BOOK.CBZ", ""));
        assertEquals(Format.TEXT, Format.guess("main.ts", "text/typescript"));
        assertEquals(Format.OFFICE, Format.sniff("PK\003\004".getBytes(), Format.OFFICE));
        assertEquals(Format.PDF, Format.sniff("%PDF-1.7".getBytes(), Format.HEX));
        assertEquals(Format.HEX, Format.sniff(new byte[]{0,1,2}, Format.HEX));
    }
}
